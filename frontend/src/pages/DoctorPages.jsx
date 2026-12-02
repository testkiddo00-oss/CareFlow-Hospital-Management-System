import { useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { CalendarDays, Users, CheckCircle2, Clock, Hourglass, CalendarClock, Pill, NotebookPen, FileText, Search, Building2, Plus, Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, useApi, todayISO, fmtDate } from "@/lib/api";
import { PageHeader, StatCard, Card, Avatar, Loading, Empty, ErrorBox, Modal, Field, Table } from "@/components/Common";
import AppointmentsTable from "@/components/AppointmentsTable";
import PatientDetail, { RxForm, RxCard } from "@/components/PatientDetail";
import ScheduleEditor from "@/components/ScheduleEditor";

const useNow = () => new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export function DoctorOverview() {
  const me = useApi("/doctor/me");
  const st = useApi("/stats/overview");
  const pats = useApi("/patients");
  const nav = useNavigate();
  const [noteOpen, setNoteOpen] = useState(false);
  const [notePid, setNotePid] = useState("");
  const [noteText, setNoteText] = useState("");
  const [noteObs, setNoteObs] = useState("");
  const [noteVisible, setNoteVisible] = useState(false);
  const [noteBusy, setNoteBusy] = useState(false);
  const today = useNow();
  const d = me.data;
  const s = st.data || {};
  const actions = [[CalendarDays, "Appointments", "appointments", "border-wecare-200 text-wecare-700"], [CalendarClock, "Manage schedule", "schedule", "border-teal-200 text-teal-700"],
    [Pill, "Write Rx", "prescriptions", "border-violet-200 text-violet-700"], [NotebookPen, "Clinical note", "patients", "border-rose-200 text-rose-600"], [FileText, "Upload report", "patients", "border-amber-200 text-amber-700"]];
  return (
    <div className="space-y-5">
      <div className="rounded-3xl p-6 sm:p-8 text-white bg-gradient-to-r from-teal-700 via-teal-600 to-wecare-600 flex flex-col md:flex-row md:items-center gap-5 fade-up" data-testid="doctor-hero">
        {d ? <Avatar src={d.photo_url} name={d.name} size="w-24 h-24" /> : <div className="w-24 h-24 rounded-full bg-white/20" />}
        <div className="flex-1">
          <h1 className="text-2xl sm:text-4xl font-extrabold" data-testid="page-title">Welcome, {d?.name || "Doctor"}</h1>
          <p className="text-sm text-white/85 mt-1">{d?.specialization} · {d?.experience_years} years experience</p>
          <p className="text-sm text-white/85 flex items-center gap-1.5"><Building2 className="w-4 h-4" /> {d?.department_name || "No department"} · <span className="capitalize">{d?.verification}</span></p>
        </div>
        <div className="bg-white text-slate-900 rounded-2xl px-4 py-3 text-sm font-bold">{today}</div>
      </div>
      {d?.verification !== "verified" && d && <ErrorBox message="Your profile is awaiting administrator verification. Patients cannot book you until it is verified." />}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard label="Today's appointments" value={s.today} icon={CalendarDays} testid="dstat-today" />
        <StatCard label="Upcoming" value={s.upcoming} icon={Clock} tone="violet" testid="dstat-upcoming" />
        <StatCard label="Waiting now" value={s.waiting} icon={LogIn} tone="amber" testid="dstat-waiting" />
        <StatCard label="Pending requests" value={s.pending} icon={Hourglass} tone="rose" testid="dstat-pending" />
        <StatCard label="Completed" value={s.completed} icon={CheckCircle2} tone="teal" testid="dstat-completed" />
        <StatCard label="Total patients" value={s.patients} icon={Users} tone="slate" testid="dstat-patients" />
      </div>
      <div>
        <h2 className="text-lg font-bold mb-3">Quick actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">{actions.map(([I, l, p, c]) => (
          <button key={l} onClick={() => l === "Clinical note" ? setNoteOpen(true) : nav(`/doctor/${p}`)} className={`cf-card border-2 ${c} p-4 flex flex-col items-center gap-2 font-semibold text-sm hover:-translate-y-0.5 transition-transform`} data-testid={`quick-${l.toLowerCase().replace(/ /g, "-")}`}><I className="w-6 h-6" /> {l}</button>
        ))}</div>
        {noteOpen && <Modal open wide onClose={() => setNoteOpen(false)} title="New clinical note" testid="clinical-note-modal">
          <Field label="Patient *"><select className="cf-input" value={notePid} onChange={(e) => setNotePid(e.target.value)} data-testid="cn-patient"><option value="">Select assigned patient</option>{(pats.data || []).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.phone}</option>)}</select></Field>
          <Field label="Clinical note *"><textarea required rows={4} className="cf-input h-auto py-2" value={noteText} onChange={(e) => setNoteText(e.target.value)} data-testid="cn-note" /></Field>
          <Field label="Observations"><textarea rows={2} className="cf-input h-auto py-2" value={noteObs} onChange={(e) => setNoteObs(e.target.value)} data-testid="cn-obs" /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={noteVisible} onChange={(e) => setNoteVisible(e.target.checked)} data-testid="cn-visible" /> Share with patient</label>
          <button disabled={noteBusy || !notePid || noteText.trim().length < 2} className="cf-btn-primary" data-testid="cn-save" onClick={async () => {
            setNoteBusy(true);
            try { await api.post("/notes", { patient_id: notePid, note: noteText, observations: noteObs, visible_to_patient: noteVisible }); toast.success("Clinical note saved"); setNoteOpen(false); setNoteText(""); setNoteObs(""); setNotePid(""); setNoteVisible(false); } catch (e) { toast.error(errMsg(e)); } finally { setNoteBusy(false); }
          }}>{noteBusy && <Loader2 className="w-4 h-4 animate-spin" />} Save note</button>
        </Modal>}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2"><AppointmentsTable role="doctor" compact initial={{ scope: "upcoming", limit: 8 }} title="Upcoming appointments" /></div>
        <Card title="Recent patients" action={<Link to="/doctor/patients" className="text-xs font-bold text-wecare-700" data-testid="recent-patients-all">View all</Link>}>
          {pats.loading ? <Loading /> : pats.data?.length ? <div className="divide-y">{pats.data.slice(0, 6).map((p) => (
            <Link key={p.id} to={`/doctor/patients/${p.id}`} className="py-2.5 flex items-center gap-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg" data-testid={`recent-patient-${p.id}`}><Avatar name={p.name} size="w-8 h-8" /><div className="flex-1"><p className="text-sm font-bold">{p.name}</p><p className="text-xs text-slate-500">Last visit {fmtDate(p.last_visit)}</p></div></Link>
          ))}</div> : <Empty title="No patients yet" />}
        </Card>
      </div>
    </div>
  );
}

export function DoctorAppointments() {
  return <div><PageHeader title="Appointments" subtitle="Accept or reject requests, complete consultations, reschedule within your availability." /><AppointmentsTable role="doctor" /></div>;
}

export function DoctorSchedule() {
  const me = useApi("/doctor/me");
  return <div><PageHeader title="My schedule" subtitle="These settings directly control which slots patients and reception can book." />{me.data ? <ScheduleEditor doctorId={me.data.id} /> : <Loading />}</div>;
}

export function DoctorPatients() {
  const [q, setQ] = useState("");
  const list = useApi(`/patients?q=${encodeURIComponent(q)}`);
  return (
    <div>
      <PageHeader title="Patient records" subtitle="Only patients who have appointments with you are listed." />
      <Card>
        <div className="relative mb-4 max-w-sm"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="cf-input pl-9" placeholder="Search patients" value={q} onChange={(e) => setQ(e.target.value)} data-testid="doctor-patient-search" /></div>
        {list.loading ? <Loading /> : list.error ? <ErrorBox message={list.error} /> : list.data.length === 0 ? <Empty title="No assigned patients" /> : (
          <Table head={["Patient", "Phone", "Visits", "Last visit", ""]} testid="doctor-patients-table">
            {list.data.map((p) => <tr key={p.id}><td className="cf-td font-bold">{p.name}</td><td className="cf-td">{p.phone}</td><td className="cf-td">{p.appointment_count}</td><td className="cf-td">{fmtDate(p.last_visit)}</td>
              <td className="cf-td"><Link to={`/doctor/patients/${p.id}`} className="cf-btn-outline cf-btn-sm" data-testid={`doctor-patient-open-${p.id}`}>Open record</Link></td></tr>)}
          </Table>
        )}
      </Card>
    </div>
  );
}

export function DoctorPatientView() {
  const { pid } = useParams();
  return <div><PageHeader title="Patient record" actions={<Link to="/doctor/patients" className="cf-btn-ghost" data-testid="patient-back-btn">Back</Link>} /><PatientDetail pid={pid} role="doctor" /></div>;
}

export function DoctorPrescriptions() {
  const rx = useApi("/prescriptions");
  const pats = useApi("/patients");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [pid, setPid] = useState("");
  const list = (rx.data || []).filter((r) => `${r.patient_name} ${r.diagnosis} ${r.code}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <PageHeader title="Prescriptions" subtitle="Your prescription history." actions={<button className="cf-btn-primary" onClick={() => setOpen(true)} data-testid="new-rx-btn"><Plus className="w-4 h-4" /> New prescription</button>} />
      <Card>
        <div className="relative mb-4 max-w-sm"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="cf-input pl-9" placeholder="Search patient, diagnosis or Rx ID" value={q} onChange={(e) => setQ(e.target.value)} data-testid="rx-search" /></div>
        {rx.loading ? <Loading /> : list.length === 0 ? <Empty title="No prescriptions" /> : <div className="space-y-3">{list.map((r) => <div key={r.id}><p className="text-xs font-bold text-slate-500 mb-1">Patient: {r.patient_name}</p><RxCard rx={r} /></div>)}</div>}
      </Card>
      {open && <Modal open wide onClose={() => setOpen(false)} title="New prescription" testid="new-rx-modal">
        <Field label="Patient *"><select className="cf-input" value={pid} onChange={(e) => setPid(e.target.value)} data-testid="new-rx-patient"><option value="">Select assigned patient</option>{(pats.data || []).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.phone}</option>)}</select></Field>
        {pid && <RxForm patientId={pid} onSaved={() => { setOpen(false); setPid(""); rx.reload(); }} />}
      </Modal>}
    </div>
  );
}

export function DoctorProfile() {
  const me = useApi("/doctor/me");
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const v = f || me.data;
  if (!v) return <Loading />;
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await api.put("/doctor/me", { bio: v.bio, qualifications: v.qualifications, photo_url: v.photo_url, languages: v.languages, phone: v.phone || "" }); toast.success("Profile saved"); me.reload(); setF(null); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  const set = (k) => (e) => setF({ ...v, [k]: e.target.value });
  return (
    <div>
      <PageHeader title="My profile" subtitle="Department, specialization and verification are managed by the administrator." />
      <Card className="max-w-3xl">
        <div className="flex items-center gap-4 mb-5"><Avatar src={v.photo_url} name={v.name} size="w-16 h-16" /><div><p className="font-bold text-lg">{v.name}</p><p className="text-sm text-slate-500">{v.specialization} · {v.department_name} · {v.email}</p></div></div>
        <form onSubmit={save} className="grid sm:grid-cols-2 gap-3">
          <Field label="Qualifications"><input className="cf-input" value={v.qualifications || ""} onChange={set("qualifications")} data-testid="dp-qualifications" /></Field>
          <Field label="Languages"><input className="cf-input" value={v.languages || ""} onChange={set("languages")} data-testid="dp-languages" /></Field>
          <Field label="Phone"><input className="cf-input" value={v.phone || ""} onChange={set("phone")} data-testid="dp-phone" /></Field>
          <Field label="Photo URL"><input className="cf-input" value={v.photo_url || ""} onChange={set("photo_url")} data-testid="dp-photo" /></Field>
          <Field label="Bio" className="sm:col-span-2"><textarea rows={3} className="cf-input h-auto py-2" value={v.bio || ""} onChange={set("bio")} data-testid="dp-bio" /></Field>
          <button disabled={busy} className="cf-btn-primary sm:col-span-2 justify-self-start" data-testid="dp-save">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Save profile</button>
        </form>
      </Card>
    </div>
  );
}

export const todayStr = todayISO;
