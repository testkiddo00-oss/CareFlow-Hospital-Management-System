import os
import re
import asyncio
import ipaddress
import logging
import smtplib
import httpx
from email.message import EmailMessage
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse

logger = logging.getLogger("careflow.email")
EMAIL_PROVIDER = (os.environ.get("EMAIL_PROVIDER") or "console").strip().lower()

_SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK = ("reply with your password", "reply with the code", "send your password", "cvv",
             "send us your password", "enter your password below", "confirm your card number",
             "your full card number", "seed phrase", "recovery phrase", "verify your card",
             "social security number", "confirm your bank details")
_HOSTISH = re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", re.I)


def _host_ok(host: str) -> bool:
    if not host or "xn--" in host:
        return False
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS)


def _same_site(shown: str, real: str) -> bool:
    return shown == real or real.endswith("." + shown) or shown.endswith("." + real)


class _EmailScan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.urls, self.anchors = set(), [], []
        self._href, self._text = None, []

    def handle_starttag(self, tag, attrs):
        self.tags.add(tag.lower())
        self.urls += [v for k, v in attrs if k.lower() in ("href", "src") and v]
        if tag.lower() == "a":
            self._href = dict((k.lower(), v) for k, v in attrs).get("href")
            self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self._href is not None:
            self.anchors.append((self._href, "".join(self._text)))
            self._href, self._text = None, []


def _local_dev_http(url: str) -> bool:
    # The console provider is for local development only. Allow its loopback reset
    # links to use http://localhost, while real email providers stay https-only.
    if EMAIL_PROVIDER not in ("console", "dev", ""):
        return False
    parsed = urlparse(url)
    return parsed.scheme == "http" and parsed.hostname == "localhost"


def _assert_safe_email(subject: str, html: str) -> None:
    scan = _EmailScan()
    scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK:
        if p in body:
            raise ValueError(f"Email asks the recipient for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://") and not _local_dev_http(low):
            raise ValueError(f"Email links/assets must be absolute https (http://localhost only for console dev): {url!r} (G3)")
        host = urlparse(low).hostname or ""
        if not _host_ok(host) or urlparse(low).username is not None:
            raise ValueError(f"Shortened, numeric-host or credential-bearing URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH.finditer(text):
            if not _same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} != real link host {real!r} (G3)")


async def _send_resend(*, to, subject, html):
    api_key = os.environ.get("RESEND_API_KEY") or os.environ.get("EMAIL_API_KEY")
    if not api_key:
        logger.warning("Resend provider selected but RESEND_API_KEY/EMAIL_API_KEY is missing")
        return False
    from_addr = os.environ.get("EMAIL_FROM") or os.environ.get("EMAIL_FROM_ADDRESS")
    if not from_addr:
        from_name = os.environ.get("EMAIL_FROM_NAME", "CareFlow")
        from_addr = f"{from_name} <onboarding@resend.dev>"
    payload = {"from": from_addr, "to": [to], "subject": subject, "html": html}
    reply_to = os.environ.get("EMAIL_REPLY_TO")
    if reply_to:
        payload["reply_to"] = reply_to
    try:
        async with httpx.AsyncClient(timeout=30) as c:
            r = await c.post("https://api.resend.com/emails", headers={"Authorization": f"Bearer {api_key}"}, json=payload)
        r.raise_for_status()
        return True
    except httpx.HTTPStatusError as e:
        logger.warning("Resend refused %s: %s", e.response.status_code, e.response.text[:300])
    except Exception as e:
        logger.error("Resend error: %s", e)
    return False


async def _send_smtp(*, to, subject, html):
    host = os.environ.get("SMTP_HOST")
    if not host:
        logger.warning("SMTP provider selected but SMTP_HOST is missing")
        return False
    port = int(os.environ.get("SMTP_PORT", "587"))
    username = os.environ.get("SMTP_USERNAME")
    password = os.environ.get("SMTP_PASSWORD")
    use_tls = os.environ.get("SMTP_USE_TLS", "true").lower() not in ("false", "0", "no")
    from_addr = os.environ.get("EMAIL_FROM") or os.environ.get("SMTP_FROM") or os.environ.get("EMAIL_FROM_ADDRESS")
    if not from_addr:
        from_addr = username or "careflow@localhost"
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_addr
    msg["To"] = to
    reply_to = os.environ.get("EMAIL_REPLY_TO")
    if reply_to:
        msg["Reply-To"] = reply_to
    msg.set_content("This email requires an HTML-capable client.")
    msg.add_alternative(html, subtype="html")

    def _send():
        with smtplib.SMTP(host, port, timeout=30) as s:
            if use_tls:
                s.starttls()
            if username:
                s.login(username, password or "")
            s.send_message(msg)

    try:
        await asyncio.to_thread(_send)
        return True
    except Exception as e:
        logger.error("SMTP error: %s", e)
        return False


async def _send_console(*, to, subject, html):
    logger.info("EMAIL (console provider) to=%s subject=%s\n%s", to, subject, html)
    return True


async def send_email(*, to: str, subject: str, html: str) -> bool:
    _assert_safe_email(subject, html)
    if EMAIL_PROVIDER in ("resend",):
        return await _send_resend(to=to, subject=subject, html=html)
    if EMAIL_PROVIDER in ("smtp",):
        return await _send_smtp(to=to, subject=subject, html=html)
    if EMAIL_PROVIDER in ("console", "dev", "log", ""):
        return await _send_console(to=to, subject=subject, html=html)
    logger.warning("Unknown EMAIL_PROVIDER=%s; falling back to console", EMAIL_PROVIDER)
    return await _send_console(to=to, subject=subject, html=html)


def reset_email_html(name: str, link: str) -> str:
    brand = escape(os.environ.get("EMAIL_FROM_NAME", "CareFlow"))
    return (f'<table role="presentation" width="100%"><tr><td style="padding:24px;font-family:Arial,sans-serif;color:#0f172a">'
            f'<h2 style="color:#2563eb;margin:0 0 12px">{brand}</h2>'
            f'<p>Hi {escape(name)},</p><p>We received a request to reset your {brand} password. This link is valid for 1 hour.</p>'
            f'<p><a href="{escape(link)}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none">Reset password</a></p>'
            f'<p style="font-size:12px;color:#64748b">If you did not request this, you can ignore this email. Sent by {brand}. '
            f'We never ask for your password by email.</p></td></tr></table>')