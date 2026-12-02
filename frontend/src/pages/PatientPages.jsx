import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarDays, Search, FileText, Pill, Siren, PhoneCall, ChevronRight, Loader2, NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, useApi, fmtDate, fmtDateTime } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { PageHeader, Card, Avatar, Loading, Empty, ErrorBox, Badge, Field } from "@/components/Common";
import AppointmentsTable from "@/components/AppointmentsTable";
import BookingFlow from "@/components/BookingFlow";
import { RxCard, ReportRow, NoteCard } from "@/components/PatientDetail";
import { SosDialog } from "@/components/SosDialog";
import { useNotifications } from "@/components/NotificationBell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const EmergencyCard = ({ phone }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="cf-card p-5 text-center" data-testid="patient-emergency-card">
      <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto"><Siren className="w-7 h-7" /></div>
      <p className="font-extrabold text-lg mt-3">Emergency Help</p>
      <button className="cf-btn-danger w-full mt-3" onClick={() => setOpen(true)} data-testid="patient-sos-btn">Emergency Help</button>
      <a href={`tel:${phone}`} className="mt-3 flex items-center justify-center gap-2 text-sm font-bold text-slate-700" data-testid="patient-call-er"><PhoneCall className="w-4 h-4" /> {phone}</a>
      {open && <SosDialog open phone={phone} onClose={() => setOpen(false)} />}
    </div>
  );
};

export function PatientOverview() {
  const { user } = useAuth();
  const nav = useNavigate();
  const up = useApi("/appointments?scope=upcoming&limit=3");
  const rec = useApi("/me/records");
  const settings = useApi("/public/settings");
  const notes = useNotifications(false);
  const [q, setQ] = useState("");
  const phone = settings.data?.emergency_phone || "7304091426";
  return (
    <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
      <div className="xl:col-span-3 space-y-5">
        <div className="flex items-center gap-4 fade-up"><Avatar name={user.name} size="w-16 h-16" /><div><p className="text-sm text-slate-500">Welcome back,</p><h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight" data-testid="page-title">{user.name}</h1></div></div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Card title="Upcoming Appointments" action={<Link to="/patient/appointments" data-testid="upcoming-all"><ChevronRight className="w-5 h-5" /></Link>} testid="upcoming-card">
            {up.loading ? <Loading /> : up.data?.length ? <div className="space-y-2">{up.data.map((a) => (
              <div key={a.id} className="rounded-xl border border-slate-200 p-3 flex items-center gap-3" data-testid={`upcoming-${a.code}`}>
                <div className="w-12 text-center rounded-lg bg-slate-50 py-1"><p className="text-[10px] font-bold text-slate-500">{new Date(`${a.date}T00:00:00`).toLocaleString(undefined, { month: "short" })}</p><p className="font-extrabold">{a.date.slice(8)}</p></div>
                <div className="flex-1 min-w-0"><p className="font-bold text-sm truncate">{a.department_name}</p><p className="text-xs text-slate-500 truncate">{a.doctor_name} · {a.start_time}</p></div><Badge value={a.status} />
              </div>
            ))}</div> : <Empty title="No upcoming appointments" action={<Link to="/patient/book" className="cf-btn-primary cf-btn-sm" data-testid="empty-book-btn">Book now</Link>} />}
          </Card>
          <Card title="Find a Doctor" testid="find-doctor-card">
            <form onSubmit={(e) => { e.preventDefault(); nav("/patient/book"); }} className="space-y-3">
              <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="cf-input pl-9" placeholder="Search doctor or specialty" value={q} onChange={(e) => setQ(e.target.value)} data-testid="overview-doctor-search" /></div>
              <button className="w-full cf-btn bg-teal-600 text-white hover:bg-teal-700" data-testid="overview-find-doctor-btn">Search & book</button>
            </form>
          </Card>
          <Card title="Recent Reports" action={<Link to="/patient/records" data-testid="reports-all"><ChevronRight className="w-5 h-5" /></Link>}>
            {rec.data ? (rec.data.reports.length ? <div className="space-y-2">{rec.data.reports.slice(0, 2).map((r) => <ReportRow key={r.id} r={r} />)}</div> : <Empty title="No reports yet" />) : <Loading />}
          </Card>
          <Card title="Prescriptions" action={<Link to="/patient/records" data-testid="rx-all"><ChevronRight className="w-5 h-5" /></Link>}>
            {rec.data ? (rec.data.prescriptions.length ? <div className="space-y-2">{rec.data.prescriptions.slice(0, 2).map((r) => (
              <div key={r.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3"><span className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center"><Pill className="w-4 h-4" /></span><div className="flex-1 min-w-0"><p className="font-bold text-sm">{r.medicines.map((m) => m.name).join(", ")}</p><p className="text-xs text-slate-500">{r.diagnosis} · {fmtDate(r.date)}</p></div></div>
            ))}</div> : <Empty title="No prescriptions yet" />) : <Loading />}
          </Card>
        </div>
      </div>
      <div className="space-y-5">
        <Card title="Notification Center" testid="patient-notification-center">
          {notes.items.length ? <div className="space-y-2">{notes.items.slice(0, 4).map((n) => (
            <div key={n.id} className={`rounded-xl p-3 border ${n.read ? "border-slate-100" : "border-wecare-200 bg-wecare-50/50"}`}><p className="text-sm font-bold">{n.title}</p><p className="text-xs text-slate-500">{n.message}</p><p className="text-[10px] text-slate-400 mt-1">{fmtDateTime(n.created_at)}</p></div>
          ))}</div> : <Empty title="No notifications" />}
        </Card>
        <EmergencyCard phone={phone} />
      </div>
    </div>
  );
}

export function PatientBook() {
  return <div><PageHeader title="Find a doctor & book" subtitle="Only verified doctors with free slots from their live schedule are shown." /><BookingFlow /></div>;
}

export function PatientAppointments() {
  const settings = useApi("/public/settings");
  return (
    <div>
      <PageHeader title="My appointments" subtitle={`You can cancel online up to ${settings.data?.cancel_cutoff_hours ?? 2} hours before the appointment.`} actions={<Link to="/patient/book" className="cf-btn-primary" data-testid="book-new-btn"><CalendarDays className="w-4 h-4" /> Book appointment</Link>} />
      <AppointmentsTable role="patient" />
    </div>
  );
}

export function PatientRecords() {
  const rec = useApi("/me/records");
  if (rec.loading) return <Loading />;
  if (rec.error) return <ErrorBox message={rec.error} onRetry={rec.reload} />;
  const r = rec.data;
  const visits = r.appointments.filter((a) => a.status === "completed");
  return (
    <div>
      <PageHeader title="Medical records" subtitle="Doctor-authored records are read-only." />
      <Tabs defaultValue="rx">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="rx" data-testid="records-tab-rx"><Pill className="w-3.5 h-3.5 mr-1" /> Prescriptions ({r.prescriptions.length})</TabsTrigger>
          <TabsTrigger value="reports" data-testid="records-tab-reports"><FileText className="w-3.5 h-3.5 mr-1" /> Reports ({r.reports.length})</TabsTrigger>
          <TabsTrigger value="notes" data-testid="records-tab-notes"><NotebookPen className="w-3.5 h-3.5 mr-1" /> Consultation notes ({r.notes.length})</TabsTrigger>
          <TabsTrigger value="visits" data-testid="records-tab-visits"><CalendarDays className="w-3.5 h-3.5 mr-1" /> Consultation history ({visits.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="rx"><Card>{r.prescriptions.length ? <div className="space-y-3">{r.prescriptions.map((x) => <RxCard key={x.id} rx={x} />)}</div> : <Empty />}</Card></TabsContent>
        <TabsContent value="reports"><Card>{r.reports.length ? <div className="space-y-2">{r.reports.map((x) => <ReportRow key={x.id} r={x} />)}</div> : <Empty />}</Card></TabsContent>
        <TabsContent value="notes"><Card>{r.notes.length ? <div className="space-y-3">{r.notes.map((x) => <NoteCard key={x.id} n={x} />)}</div> : <Empty title="No shared notes" text="Your doctor decides which consultation notes are shared with you." />}</Card></TabsContent>
        <TabsContent value="visits"><Card>{visits.length ? <div className="divide-y">{visits.map((a) => <div key={a.id} className="py-2.5 flex flex-wrap gap-3 text-sm"><span className="font-mono text-xs font-bold">{a.code}</span><span>{fmtDate(a.date)}</span><span className="text-slate-500">{a.doctor_name}</span><span className="text-slate-500">{a.reason}</span></div>)}</div> : <Empty />}</Card></TabsContent>
      </Tabs>
    </div>
  );
}

export function PatientProfile() {
  const p = useApi("/me/patient");
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const v = f || p.data;
  if (!v) return <Loading />;
  const set = (k) => (e) => setF({ ...v, [k]: e.target.value });
  const setEc = (k) => (e) => setF({ ...v, emergency_contact: { ...v.emergency_contact, [k]: e.target.value } });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const keys = ["name", "phone", "dob", "gender", "blood_group", "address", "allergies", "medical_history", "emergency_contact"];
    try { await api.put("/me/patient", Object.fromEntries(keys.map((k) => [k, v[k] ?? ""]))); toast.success("Profile saved"); p.reload(); setF(null); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  const ec = v.emergency_contact || {};
  return (
    <div>
      <PageHeader title="My profile" />
      <form onSubmit={save} className="space-y-5 max-w-3xl">
        <Card title="Personal details"><div className="grid sm:grid-cols-2 gap-3">
          <Field label="Full name"><input required minLength={2} className="cf-input" value={v.name || ""} onChange={set("name")} data-testid="pp-name" /></Field>
          <Field label="Phone"><input required className="cf-input" value={v.phone || ""} onChange={set("phone")} data-testid="pp-phone" /></Field>
          <Field label="Date of birth"><input type="date" className="cf-input" value={v.dob || ""} onChange={set("dob")} data-testid="pp-dob" /></Field>
          <Field label="Gender"><select className="cf-input" value={v.gender || ""} onChange={set("gender")} data-testid="pp-gender"><option value="">—</option><option>Female</option><option>Male</option><option>Other</option></select></Field>
          <Field label="Blood group"><select className="cf-input" value={v.blood_group || ""} onChange={set("blood_group")} data-testid="pp-blood"><option value="">—</option>{["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((b) => <option key={b}>{b}</option>)}</select></Field>
          <Field label="Address"><input className="cf-input" value={v.address || ""} onChange={set("address")} data-testid="pp-address" /></Field>
        </div></Card>
        <Card title="Emergency contact"><div className="grid sm:grid-cols-3 gap-3">
          <Field label="Name"><input className="cf-input" value={ec.name || ""} onChange={setEc("name")} data-testid="pp-ec-name" /></Field>
          <Field label="Phone"><input className="cf-input" value={ec.phone || ""} onChange={setEc("phone")} data-testid="pp-ec-phone" /></Field>
          <Field label="Relation"><input className="cf-input" value={ec.relation || ""} onChange={setEc("relation")} data-testid="pp-ec-relation" /></Field>
        </div></Card>
        <Card title="Self-reported medical history"><div className="grid gap-3">
          <Field label="Allergies"><input className="cf-input" value={v.allergies || ""} onChange={set("allergies")} data-testid="pp-allergies" /></Field>
          <Field label="Medical history"><textarea rows={3} className="cf-input h-auto py-2" value={v.medical_history || ""} onChange={set("medical_history")} data-testid="pp-history" /></Field>
        </div></Card>
        <button disabled={busy} className="cf-btn-primary" data-testid="pp-save">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Save profile</button>
      </form>
    </div>
  );
}

export function PatientEmergency() {
  const settings = useApi("/public/settings");
  const mine = useApi("/emergencies/mine");
  const [mode, setMode] = useState(null);
  const phone = settings.data?.emergency_phone || "7304091426";
  return (
    <div>
      <PageHeader title="Emergency help" subtitle="For life-threatening situations call the ER line or 112 immediately — do not book an appointment." />
      <div className="grid md:grid-cols-3 gap-4 mb-5">
        <a href={`tel:${phone}`} className="cf-card p-5 border-rose-200 hover:bg-rose-50" data-testid="pe-call"><PhoneCall className="w-6 h-6 text-rose-600" /><p className="font-bold mt-2">Call ER {phone}</p><p className="text-xs text-slate-500">24/7 hospital emergency desk</p></a>
        <button onClick={() => setMode("sos")} className="cf-card p-5 text-left hover:bg-rose-50" data-testid="pe-sos"><Siren className="w-6 h-6 text-rose-600" /><p className="font-bold mt-2">SOS alert</p><p className="text-xs text-slate-500">Alerts hospital staff inside CareFlow (with confirmation)</p></button>
        <button onClick={() => setMode("form")} className="cf-card p-5 text-left hover:bg-wecare-50" data-testid="pe-request"><FileText className="w-6 h-6 text-wecare-600" /><p className="font-bold mt-2">Detailed request</p><p className="text-xs text-slate-500">Describe the situation and set a priority</p></button>
      </div>
      <Card title="My emergency requests">
        {mine.loading ? <Loading /> : mine.data?.length ? <div className="divide-y">{mine.data.map((c) => (
          <div key={c.id} className="py-3 flex flex-wrap items-center gap-2 text-sm" data-testid={`my-er-${c.code}`}><span className="font-mono text-xs font-bold">{c.code}</span><Badge value={c.priority} /><Badge value={c.status} /><span className="flex-1 text-slate-600">{c.description}</span><span className="text-xs text-slate-400">{fmtDateTime(c.created_at)}</span></div>
        ))}</div> : <Empty title="No emergency requests" />}
      </Card>
      {mode && <SosDialog open sos={mode === "sos"} phone={phone} onClose={() => { setMode(null); mine.reload(); }} />}
    </div>
  );
}
