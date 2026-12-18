import os
import logging
import secrets
from datetime import datetime, timezone, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field

from core import (db, new_id, now_iso, hash_password, verify_password, make_token, decode_token, public_user,
                  get_current_user, notify_roles, audit, get_settings, rate_limit, client_ip, revoke_sessions)
from emailer import send_email, reset_email_html

router = APIRouter(prefix="/api/auth")
logger = logging.getLogger("careflow.auth")


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str = Field(min_length=6, max_length=20)
    dob: Optional[str] = None
    gender: Optional[str] = None


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=128)


class ChangePwIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class ProfileUpdateIn(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    photo_url: Optional[str] = None


def _cookie_secure() -> bool:
    if os.environ.get("COOKIE_SECURE") is not None:
        return os.environ.get("COOKIE_SECURE", "").lower() in ("1", "true", "yes")
    return (os.environ.get("FRONTEND_URL", "")).strip().lower().startswith("https://")


def _cookie_samesite() -> str:
    return "none" if _cookie_secure() else "lax"


def set_auth_cookies(resp: Response, uid: str, tv: int = 0):
    secure = _cookie_secure()
    samesite = _cookie_samesite()
    resp.set_cookie("access_token", make_token(uid, "access", tv), httponly=True, secure=secure, samesite=samesite, max_age=1800, path="/")
    resp.set_cookie("refresh_token", make_token(uid, "refresh", tv), httponly=True, secure=secure, samesite=samesite, max_age=604800, path="/")


@router.post("/register")
async def register(body: RegisterIn, request: Request, response: Response):
    rate_limit(request, "register", 10, 3600)
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "An account with this email already exists")
    uid = new_id()
    user = {"id": uid, "email": email, "password_hash": hash_password(body.password), "name": body.name.strip(), "role": "patient",
            "phone": body.phone, "active": True, "permissions": [], "created_at": now_iso()}
    await db.users.insert_one(user)
    await db.patients.insert_one({"id": new_id(), "user_id": uid, "name": user["name"], "email": email, "phone": body.phone,
                                  "dob": body.dob, "gender": body.gender, "blood_group": None, "address": "", "allergies": "",
                                  "medical_history": "", "emergency_contact": {"name": "", "phone": "", "relation": ""},
                                  "source": "online", "created_at": now_iso(), "updated_at": now_iso()})
    if (await get_settings())["notify_admin_on_registration"]:
        await notify_roles(["admin"], "New patient registration", f"{user['name']} registered online.", "registration", "/admin/patients")
    await audit(user, "register", "user", uid)
    set_auth_cookies(response, uid)
    return public_user(user)


@router.post("/login")
async def login(body: LoginIn, request: Request, response: Response):
    rate_limit(request, "login", 30, 300)
    email = body.email.lower()
    ident = email
    att = await db.login_attempts.find_one({"identifier": ident})
    if att and att.get("count", 0) >= 5 and att.get("locked_until") and datetime.fromisoformat(att["locked_until"]) > datetime.now(timezone.utc):
        raise HTTPException(429, "Too many failed attempts. Try again in 15 minutes.")
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user or not verify_password(body.password, user["password_hash"]):
        cnt = (att or {}).get("count", 0) + 1
        upd = {"identifier": ident, "count": cnt}
        if cnt >= 5:
            upd["locked_until"] = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
        await db.login_attempts.update_one({"identifier": ident}, {"$set": upd}, upsert=True)
        raise HTTPException(401, "Invalid email or password")
    if not user.get("active", True):
        raise HTTPException(403, "This account has been deactivated. Contact the hospital administrator.")
    await db.login_attempts.delete_many({"identifier": ident})
    set_auth_cookies(response, user["id"], user.get("token_version", 0))
    await audit(user, "login", "user", user["id"])
    return public_user(user)


@router.post("/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("refresh_token") or request.cookies.get("access_token")
    if token:
        try:
            kind = "refresh" if request.cookies.get("refresh_token") else "access"
            uid, tv = decode_token(token, kind)
            u = await db.users.find_one({"id": uid}, {"_id": 0, "token_version": 1})
            if u is not None and u.get("token_version", 0) == tv:
                await revoke_sessions(uid)
        except HTTPException:
            pass
    response.delete_cookie("access_token", path="/", secure=_cookie_secure(), samesite=_cookie_samesite())
    response.delete_cookie("refresh_token", path="/", secure=_cookie_secure(), samesite=_cookie_samesite())
    return {"ok": True}


@router.get("/me")
async def me(user: dict = Depends(get_current_user)):
    return public_user(user)


@router.put("/me")
async def update_me(body: ProfileUpdateIn, user: dict = Depends(get_current_user)):
    upd = {k: v for k, v in body.model_dump().items() if v is not None}
    if upd:
        await db.users.update_one({"id": user["id"]}, {"$set": upd})
    u = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})
    return public_user(u)


@router.post("/refresh")
async def refresh(request: Request, response: Response):
    token = request.cookies.get("refresh_token")
    if not token:
        raise HTTPException(401, "No refresh token")
    uid, tv = decode_token(token, "refresh")
    user = await db.users.find_one({"id": uid, "active": True}, {"_id": 0})
    if not user:
        raise HTTPException(401, "Account not available")
    if user.get("token_version", 0) != tv:
        raise HTTPException(401, "Session has been revoked")
    response.set_cookie("access_token", make_token(uid, "access", tv), httponly=True, secure=_cookie_secure(),
                        samesite=_cookie_samesite(), max_age=1800, path="/")
    return public_user(user)


@router.post("/forgot-password")
async def forgot(body: ForgotIn, request: Request):
    rate_limit(request, "forgot", 5, 900)
    user = await db.users.find_one({"email": body.email.lower(), "active": True}, {"_id": 0})
    if user:
        token = secrets.token_urlsafe(32)
        await db.password_reset_tokens.insert_one({"token": token, "user_id": user["id"], "used": False,
                                                   "expires_at": datetime.now(timezone.utc) + timedelta(hours=1)})
        link = f"{os.environ['FRONTEND_URL'].rstrip('/')}/reset-password?token={token}"
        try:
            await send_email(to=user["email"], subject="Reset your CareFlow password", html=reset_email_html(user["name"], link))
        except Exception as exc:
            # Keep the endpoint response generic and never log the reset token/link.
            logger.warning("Password reset email could not be sent for user %s (%s)", user["id"], type(exc).__name__)
    return {"message": "If an account exists for this email, a reset link has been sent."}


@router.post("/reset-password")
async def reset(body: ResetIn):
    rec = await db.password_reset_tokens.find_one({"token": body.token, "used": False})
    if not rec or rec["expires_at"].replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(400, "This reset link is invalid or has expired")
    await db.users.update_one({"id": rec["user_id"]}, {"$set": {"password_hash": hash_password(body.password)}})
    await revoke_sessions(rec["user_id"])
    await db.password_reset_tokens.update_one({"token": body.token}, {"$set": {"used": True}})
    return {"message": "Password updated. You can now sign in."}


@router.post("/change-password")
async def change_pw(body: ChangePwIn, response: Response, user: dict = Depends(get_current_user)):
    full = await db.users.find_one({"id": user["id"]})
    if not verify_password(body.current_password, full["password_hash"]):
        raise HTTPException(400, "Current password is incorrect")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(body.new_password)}})
    set_auth_cookies(response, user["id"], await revoke_sessions(user["id"]))
    return {"message": "Password changed"}
