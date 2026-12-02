import { useState } from "react";
import { Link, useNavigate, useLocation, useSearchParams, Navigate } from "react-router-dom";
import { Eye, EyeOff, Loader2, ArrowLeft, ShieldCheck, CheckCircle2 } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { useAuth, ROLE_HOME } from "@/context/AuthContext";
import { Logo, Field } from "@/components/Common";

const Shell = ({ title, subtitle, children }) => (
  <div className="min-h-screen bg-gradient-to-b from-[#edf4ff] to-white flex items-center justify-center p-4">
    <div className="bg-white w-full max-w-4xl rounded-[32px] overflow-hidden shadow-2xl border border-slate-100 grid grid-cols-1 md:grid-cols-12 min-h-[540px]">
      <div className="hidden md:flex md:col-span-5 relative bg-wecare-600 text-white p-8 flex-col justify-between overflow-hidden">
        <img src="/img/hero.jpg" alt="" className="absolute inset-0 w-full h-full object-cover opacity-25" onError={(e) => { e.currentTarget.style.display = "none"; }} />
        <div className="relative"><Logo light /></div>
        <div className="relative">
          <h3 className="text-2xl font-extrabold leading-tight">Care that flows with you.</h3>
          <p className="text-sm text-wecare-100 mt-2">Appointments, records, prescriptions and emergency help — one secure account.</p>
          <p className="text-[11px] mt-6 flex items-center gap-1.5 text-wecare-100"><ShieldCheck className="w-3.5 h-3.5" /> Passwords are hashed; sessions use secure cookies.</p>
        </div>
      </div>
      <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
        <Link to="/" className="text-xs font-semibold text-slate-500 flex items-center gap-1 mb-6 hover:text-wecare-600" data-testid="auth-back-home"><ArrowLeft className="w-3.5 h-3.5" /> Back to home</Link>
        <h1 className="text-3xl font-extrabold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-500 mt-1 mb-6">{subtitle}</p>
        {children}
      </div>
    </div>
  </div>
);

const PasswordInput = ({ value, onChange, testid, ...rest }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input type={show ? "text" : "password"} className="cf-input pr-10" value={value} onChange={onChange} data-testid={testid} {...rest} />
      <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" data-testid={`${testid}-toggle`} aria-label="Toggle password visibility">
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
};

const ErrorLine = ({ msg }) => msg ? <p className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2" data-testid="auth-error">{msg}</p> : null;

export function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [params] = useSearchParams();
  const [f, setF] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const dest = (u) => {
    const next = params.get("next") || loc.state?.from;
    return next && next.startsWith(ROLE_HOME[u.role]) ? next : ROLE_HOME[u.role];
  };
  // Allow switching accounts: always render the login form even if a session exists.
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const u = await login(f.email.trim(), f.password);
      nav(dest(u), { replace: true });
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Welcome Back!" subtitle="Sign in to your CareFlow account">
      <form onSubmit={submit} className="space-y-4" data-testid="login-form">
        <Field label="Email address"><input type="email" required className="cf-input" aria-label="Email address" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} data-testid="login-email-input" /></Field>
        <Field label="Password"><PasswordInput required aria-label="Password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} testid="login-password-input" /></Field>
        <div className="flex justify-end"><Link to="/forgot-password" className="text-xs font-semibold text-wecare-600" data-testid="forgot-password-link">Forgot password?</Link></div>
        <ErrorLine msg={err} />
        <button disabled={busy} className="cf-btn-primary w-full" data-testid="login-submit-btn">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Sign in</button>
        <p className="text-xs text-center text-slate-500">New patient? <Link to="/register" className="font-bold text-wecare-600" data-testid="login-register-link">Create an account</Link></p>
        <p className="text-[11px] text-center text-slate-400">Doctor, reception and admin accounts are issued by the hospital administrator.</p>
      </form>
    </Shell>
  );
}

export function Register() {
  const { user, register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: "", email: "", phone: "", dob: "", gender: "", password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (user) return <Navigate to={ROLE_HOME[user.role]} replace />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (f.password !== f.confirm) return setErr("Passwords do not match");
    setBusy(true);
    try {
      const { confirm, ...payload } = f;
      await register({ ...payload, dob: f.dob || null, gender: f.gender || null });
      nav("/patient", { replace: true });
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Create Account" subtitle="Patient self-registration — takes under a minute">
      <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="register-form">
        <Field label="Full name *" className="sm:col-span-2"><input required minLength={2} className="cf-input" value={f.name} onChange={set("name")} data-testid="register-name-input" /></Field>
        <Field label="Email *"><input type="email" required className="cf-input" value={f.email} onChange={set("email")} data-testid="register-email-input" /></Field>
        <Field label="Phone *"><input required minLength={6} className="cf-input" value={f.phone} onChange={set("phone")} data-testid="register-phone-input" /></Field>
        <Field label="Date of birth"><input type="date" className="cf-input" value={f.dob} onChange={set("dob")} data-testid="register-dob-input" /></Field>
        <Field label="Gender"><select className="cf-input" value={f.gender} onChange={set("gender")} data-testid="register-gender-select"><option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Other</option></select></Field>
        <Field label="Password (min 8) *"><PasswordInput required minLength={8} value={f.password} onChange={set("password")} testid="register-password-input" /></Field>
        <Field label="Confirm password *"><PasswordInput required minLength={8} value={f.confirm} onChange={set("confirm")} testid="register-confirm-input" /></Field>
        <div className="sm:col-span-2 space-y-3">
          <ErrorLine msg={err} />
          <button disabled={busy} className="cf-btn-primary w-full" data-testid="register-submit-btn">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Create patient account</button>
          <p className="text-xs text-center text-slate-500">Already registered? <Link to="/login" className="font-bold text-wecare-600" data-testid="register-login-link">Sign in</Link></p>
        </div>
      </form>
    </Shell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await api.post("/auth/forgot-password", { email });
      setDone(r.data.message);
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Forgot password" subtitle="We'll email you a secure reset link (valid 1 hour)">
      {done ? (
        <div className="text-center" data-testid="forgot-success"><CheckCircle2 className="w-10 h-10 text-teal-600 mx-auto" /><p className="text-sm mt-3">{done}</p><Link to="/login" className="cf-btn-outline mt-5">Back to login</Link></div>
      ) : (
        <form onSubmit={submit} className="space-y-4" data-testid="forgot-form">
          <Field label="Account email"><input type="email" required className="cf-input" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="forgot-email-input" /></Field>
          <ErrorLine msg={err} />
          <button disabled={busy} className="cf-btn-primary w-full" data-testid="forgot-submit-btn">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Send reset link</button>
        </form>
      )}
    </Shell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const [f, setF] = useState({ password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (f.password !== f.confirm) return setErr("Passwords do not match");
    setBusy(true);
    setErr("");
    try {
      await api.post("/auth/reset-password", { token: params.get("token") || "", password: f.password });
      setDone(true);
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Set a new password" subtitle="Choose a strong password you don't use elsewhere">
      {done ? (
        <div className="text-center" data-testid="reset-success"><CheckCircle2 className="w-10 h-10 text-teal-600 mx-auto" /><p className="text-sm mt-3">Password updated.</p><Link to="/login" className="cf-btn-primary mt-5" data-testid="reset-login-btn">Sign in</Link></div>
      ) : (
        <form onSubmit={submit} className="space-y-4" data-testid="reset-form">
          <Field label="New password"><PasswordInput required minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} testid="reset-password-input" /></Field>
          <Field label="Confirm password"><PasswordInput required minLength={8} value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} testid="reset-confirm-input" /></Field>
          <ErrorLine msg={err} />
          <button disabled={busy} className="cf-btn-primary w-full" data-testid="reset-submit-btn">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Update password</button>
        </form>
      )}
    </Shell>
  );
}
