import { Loader2, Inbox, AlertTriangle, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useState } from "react";

export const Logo = ({ light = false }) => (
  <span className="flex items-center gap-2" data-testid="careflow-logo">
    <span className="w-8 h-8 rounded-lg bg-wecare-600 flex items-center justify-center text-white shadow-md shadow-wecare-600/30">
      <Plus className="w-5 h-5" strokeWidth={3} />
    </span>
    <span className={`text-xl font-extrabold tracking-tight ${light ? "text-white" : "text-slate-900"}`}>
      Care<span className={light ? "text-wecare-300" : "text-wecare-600"}>Flow</span>
    </span>
  </span>
);

export const Loading = ({ label = "Loading…" }) => (
  <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500" data-testid="loading-state">
    <Loader2 className="w-4 h-4 animate-spin text-wecare-600" /> {label}
  </div>
);

export const Empty = ({ title = "Nothing here yet", text, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-4" data-testid="empty-state">
    <div className="w-12 h-12 rounded-2xl bg-wecare-50 text-wecare-600 flex items-center justify-center mb-3"><Inbox className="w-5 h-5" /></div>
    <p className="font-bold text-slate-800 text-sm">{title}</p>
    {text && <p className="text-xs text-slate-500 mt-1 max-w-xs">{text}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorBox = ({ message, onRetry }) => (
  <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" data-testid="error-state">
    <AlertTriangle className="w-4 h-4 shrink-0" /> <span className="flex-1">{message}</span>
    {onRetry && <button className="font-bold underline" onClick={onRetry} data-testid="error-retry-btn">Retry</button>}
  </div>
);

export const PageHeader = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 fade-up">
    <div>
      <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight" data-testid="page-title">{title}</h1>
      {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

const TONES = {
  blue: "bg-wecare-50 text-wecare-600", teal: "bg-teal-50 text-teal-600", amber: "bg-amber-50 text-amber-600",
  rose: "bg-rose-50 text-rose-600", violet: "bg-violet-50 text-violet-600", slate: "bg-slate-100 text-slate-600",
};

export const StatCard = ({ label, value, icon: Icon, tone = "blue", testid, hint }) => (
  <div className="cf-card p-4 sm:p-5 fade-up" data-testid={testid}>
    <div className="flex items-start justify-between">
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      {Icon && <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${TONES[tone]}`}><Icon className="w-4 h-4" /></span>}
    </div>
    <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1" data-testid={testid ? `${testid}-value` : undefined}>{value ?? "—"}</p>
    {hint && <p className="text-[11px] text-slate-400 mt-1">{hint}</p>}
  </div>
);

export const Card = ({ title, action, children, className = "", testid }) => (
  <section className={`cf-card p-5 fade-up ${className}`} data-testid={testid}>
    {(title || action) && (
      <div className="flex items-center justify-between mb-4 gap-2">
        <h2 className="text-base md:text-lg font-bold text-slate-900">{title}</h2>
        {action}
      </div>
    )}
    {children}
  </section>
);

const BADGE = {
  pending: "bg-amber-50 text-amber-700 border-amber-200", confirmed: "bg-wecare-50 text-wecare-700 border-wecare-200",
  checked_in: "bg-violet-50 text-violet-700 border-violet-200", completed: "bg-teal-50 text-teal-700 border-teal-200",
  cancelled: "bg-slate-100 text-slate-600 border-slate-200", rejected: "bg-rose-50 text-rose-700 border-rose-200",
  no_show: "bg-slate-100 text-slate-600 border-slate-200", verified: "bg-teal-50 text-teal-700 border-teal-200",
  critical: "bg-rose-600 text-white border-rose-600", high: "bg-orange-100 text-orange-700 border-orange-200",
  moderate: "bg-amber-50 text-amber-700 border-amber-200", low: "bg-sky-50 text-sky-700 border-sky-200",
  new: "bg-rose-50 text-rose-700 border-rose-200", acknowledged: "bg-amber-50 text-amber-700 border-amber-200",
  in_progress: "bg-wecare-50 text-wecare-700 border-wecare-200", resolved: "bg-teal-50 text-teal-700 border-teal-200",
  closed: "bg-slate-100 text-slate-600 border-slate-200", active: "bg-teal-50 text-teal-700 border-teal-200", inactive: "bg-slate-100 text-slate-500 border-slate-200",
};

export const Badge = ({ value, testid }) => (
  <span data-testid={testid} className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold capitalize whitespace-nowrap ${BADGE[value] || BADGE.closed}`}>
    {String(value || "").replace("_", " ")}
  </span>
);

export const Avatar = ({ src, name, size = "w-10 h-10" }) => {
  const [bad, setBad] = useState(false);
  const initials = (name || "?").replace("Dr. ", "").split(" ").map((x) => x[0]).slice(0, 2).join("");
  return src && !bad ? (
    <img src={src} alt={name} onError={() => setBad(true)} className={`${size} rounded-full object-cover ring-2 ring-white shrink-0`} />
  ) : (
    <span className={`${size} rounded-full bg-wecare-100 text-wecare-700 font-bold text-xs flex items-center justify-center ring-2 ring-white shrink-0`}>{initials}</span>
  );
};

export const Modal = ({ open, onClose, title, description, children, wide = false, testid }) => (
  <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
    <DialogContent className={`${wide ? "sm:max-w-3xl" : "sm:max-w-lg"} max-h-[90vh] overflow-y-auto rounded-2xl`} data-testid={testid}>
      <DialogHeader>
        <DialogTitle className="text-lg font-bold">{title}</DialogTitle>
        {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
      </DialogHeader>
      {children}
    </DialogContent>
  </Dialog>
);

export const Field = ({ label, children, className = "" }) => (
  <label className={`block ${className}`}>
    <span className="cf-label">{label}</span>
    {children}
  </label>
);

export const Table = ({ head, children, testid }) => (
  <div className="overflow-x-auto -mx-5 px-5" data-testid={testid}>
    <table className="w-full min-w-[640px]">
      <thead className="border-b border-slate-100"><tr>{head.map((h) => <th key={h} className="cf-th">{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
  </div>
);
