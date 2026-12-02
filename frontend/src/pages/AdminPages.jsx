import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Users, Stethoscope, CalendarDays, CalendarCheck, Clock, CheckCircle2, XCircle, Siren, ShieldCheck, Plus, Search, Pencil, Trash2, Loader2, UserCheck, UserX, Activity } from "lucide-react";
import { AreaChart, Area, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { toast } from "sonner";
import { api, errMsg, useApi, fmtDate, fmtDateTime, DAYS } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { PageHeader, StatCard, Card, Badge, Avatar, Loading, Empty, ErrorBox, Modal, Field, Table } from "@/components/Common";
import AppointmentsTable from "@/components/AppointmentsTable";
import PatientDetail, { PatientForm } from "@/components/PatientDetail";
import ScheduleEditor from "@/components/ScheduleEditor";

const COLORS = ["#2563eb", "#14b8a6", "#a78bfa", "#f59e0b", "#e11d48", "#64748b", "#0ea5e9"];
const PERMS = { walk_in: "Walk-in booking", register_patient: "Register/edit patients", check_in: "Check-in & no-show", cancel: "Cancel appointments", reschedule: "Reschedule", emergency: "Emergency cases" };

export function AdminOverview() {
  const { user } = useAuth();
  const st = useApi("/stats/overview");
  const an = useApi("/analytics");
  const docs = useApi("/admin/doctors");
  const logs = useApi("/admin/audit-logs");
  const s = st.data || {};
  const pending = (docs.data || []).filter((d) => d.verification === "pending");
  const verify = async (d, v) => {
    try { await api.patch(`/admin/doctors/${d.id}`, { verification: v }); toast.success(`${d.name} ${v}`); docs.reload(); st.reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4 fade-up"><Avatar name={user.name} size="w-14 h-14" /><div><p className="text-sm text-slate-500">Welcome to</p><h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight" data-testid="page-title">{user.name}</h1></div></div>
      {st.error && <ErrorBox message={st.error} onRetry={st.reload} />}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <StatCard label="Registered patients" value={s.patients} icon={Users} testid="stat-patients" />
        <StatCard label="Active doctors" value={s.doctors} icon={Stethoscope} tone="teal" testid="stat-doctors" />
        <StatCard label="Total appointments" value={s.appointments} icon={CalendarDays} tone="violet" testid="stat-appointments" />
        <StatCard label="Today's appointments" value={s.today} icon={CalendarCheck} testid="stat-today" />
        <StatCard label="Pending" value={s.pending} icon={Clock} tone="amber" testid="stat-pending" />
        <StatCard label="Completed" value={s.completed} icon={CheckCircle2} tone="teal" testid="stat-completed" />
        <StatCard label="Cancelled" value={s.cancelled} icon={XCircle} tone="slate" testid="stat-cancelled" />
        <StatCard label="Open emergencies" value={s.emergencies_open} icon={Siren} tone="rose" testid="stat-emergencies" />
        <StatCard label="Verification requests" value={s.verification_pending} icon={ShieldCheck} tone="amber" testid="stat-verification" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Card title="Total Activity" action={<Link to="/admin/analytics" className="text-xs font-bold text-wecare-700 bg-wecare-50 rounded-full px-3 py-1" data-testid="overview-all-charts">All charts</Link>}>
          {an.data ? (
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={an.data.daily}><defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#14b8a6" stopOpacity={0.4} /><stop offset="100%" stopColor="#14b8a6" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" /><XAxis dataKey="label" fontSize={10} /><YAxis allowDecimals={false} fontSize={10} /><Tooltip />
                <Area type="monotone" dataKey="appointments" stroke="#0d9488" fill="url(#g1)" strokeWidth={2} /></AreaChart>
            </ResponsiveContainer>
          ) : <Loading />}
        </Card>
        <Card title="Doctor Verification Queue" testid="verification-queue">
          {docs.loading ? <Loading /> : pending.length === 0 ? <Empty title="No pending verifications" /> : (
            <div className="divide-y">{pending.map((d) => (
              <div key={d.id} className="py-3 flex flex-wrap items-center gap-3" data-testid={`verify-row-${d.id}`}>
                <Avatar src={d.photo_url} name={d.name} size="w-9 h-9" /><div className="flex-1 min-w-0"><p className="font-bold text-sm">{d.name}</p><p className="text-xs text-slate-500">{d.specialization} · {d.qualifications}</p></div>
                <Badge value="pending" />
                <button className="cf-btn-primary cf-btn-sm" onClick={() => verify(d, "verified")} data-testid={`verify-approve-${d.id}`}>Verify</button>
                <button className="cf-btn-ghost cf-btn-sm text-rose-600" onClick={() => verify(d, "rejected")} data-testid={`verify-reject-${d.id}`}>Reject</button>
              </div>
            ))}</div>
          )}
        </Card>
        <AppointmentsTable role="admin" compact initial={{ scope: "upcoming", limit: 6 }} title="Upcoming Appointments" />
        <Card title="Recent Activity" testid="recent-activity">
          {logs.data ? (logs.data.length ? <div className="divide-y">{logs.data.slice(0, 7).map((l) => (
            <div key={l.id} className="py-2.5 flex items-center gap-3 text-sm"><span className="w-8 h-8 rounded-xl bg-wecare-50 text-wecare-600 flex items-center justify-center"><Activity className="w-4 h-4" /></span>
              <div className="flex-1 min-w-0"><p className="font-semibold capitalize">{l.action.replace(/_/g, " ")} · {l.entity}</p><p className="text-xs text-slate-500 truncate">{l.user_name} ({l.role}) {l.detail && `· ${l.detail}`}</p></div><span className="text-[11px] text-slate-400">{fmtDateTime(l.created_at)}</span></div>
          ))}</div> : <Empty />) : <Loading />}
        </Card>
      </div>
    </div>
  );
}

const DOC_EMPTY = { name: "", email: "", password: "", phone: "", department_id: "", specialization: "", qualifications: "", experience_years: 0, fee: 500, bio: "", photo_url: "" };

const DoctorFormModal = ({ doc, depts, onClose, onDone }) => {
  const [f, setF] = useState(doc ? { ...DOC_EMPTY, ...doc } : DOC_EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const prof = { name: f.name, department_id: f.department_id || null, specialization: f.specialization, qualifications: f.qualifications, experience_years: Number(f.experience_years), fee: Number(f.fee), bio: f.bio, photo_url: f.photo_url };
    try {
      if (doc) await api.patch(`/admin/doctors/${doc.id}`, prof);
      else await api.post("/admin/users", { ...prof, role: "doctor", email: f.email, password: f.password, phone: f.phone });
      toast.success(doc ? "Doctor updated" : "Doctor added — pending verification");
      onDone();
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <Modal open wide onClose={onClose} title={doc ? `Edit ${doc.name}` : "Add doctor"} testid="doctor-form-modal">
      <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Full name *"><input required className="cf-input" value={f.name} onChange={set("name")} data-testid="df-name" /></Field>
        {!doc && <Field label="Login email *"><input type="email" required className="cf-input" value={f.email} onChange={set("email")} data-testid="df-email" /></Field>}
        {!doc && <Field label="Temporary password *"><input required minLength={8} className="cf-input" value={f.password} onChange={set("password")} data-testid="df-password" /></Field>}
        {!doc && <Field label="Phone"><input className="cf-input" value={f.phone} onChange={set("phone")} data-testid="df-phone" /></Field>}
        <Field label="Department"><select className="cf-input" value={f.department_id || ""} onChange={set("department_id")} data-testid="df-department"><option value="">Unassigned</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        <Field label="Specialization *"><input required className="cf-input" value={f.specialization} onChange={set("specialization")} data-testid="df-specialization" /></Field>
        <Field label="Qualifications"><input className="cf-input" value={f.qualifications} onChange={set("qualifications")} data-testid="df-qualifications" /></Field>
        <Field label="Experience (years)"><input type="number" min={0} className="cf-input" value={f.experience_years} onChange={set("experience_years")} data-testid="df-experience" /></Field>
        <Field label="Consultation fee (₹)"><input type="number" min={0} className="cf-input" value={f.fee} onChange={set("fee")} data-testid="df-fee" /></Field>
        <Field label="Photo URL"><input className="cf-input" value={f.photo_url} onChange={set("photo_url")} data-testid="df-photo" /></Field>
        <Field label="Bio" className="sm:col-span-2"><textarea rows={2} className="cf-input h-auto py-2" value={f.bio} onChange={set("bio")} data-testid="df-bio" /></Field>
        <button disabled={busy} className="cf-btn-primary sm:col-span-2" data-testid="df-submit">{busy && <Loader2 className="w-4 h-4 animate-spin" />} {doc ? "Save changes" : "Add doctor"}</button>
      </form>
    </Modal>
  );
};

export function AdminDoctors() {
  const docs = useApi("/admin/doctors");
  const depts = useApi("/public/departments");
  const [q, setQ] = useState("");
  const [modal, setModal] = useState(null);
  const patch = async (d, body, msg) => { try { await api.patch(`/admin/doctors/${d.id}`, body); toast.success(msg); docs.reload(); } catch (e) { toast.error(errMsg(e)); } };
  const list = (docs.data || []).filter((d) => `${d.name} ${d.specialization} ${d.department_name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <PageHeader title="Doctors" subtitle="Add, verify, assign departments and monitor doctor activity." actions={<button className="cf-btn-primary" onClick={() => setModal({ type: "add" })} data-testid="add-doctor-btn"><Plus className="w-4 h-4" /> Add doctor</button>} />
      <Card>
        <div className="relative mb-4 max-w-sm"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="cf-input pl-9" placeholder="Search doctors" value={q} onChange={(e) => setQ(e.target.value)} data-testid="doctor-admin-search" /></div>
        {docs.loading ? <Loading /> : docs.error ? <ErrorBox message={docs.error} /> : list.length === 0 ? <Empty /> : (
          <Table head={["Doctor", "Department", "Qualifications", "Availability", "Appointments", "Status", "Actions"]} testid="admin-doctors-table">
            {list.map((d) => (
              <tr key={d.id} data-testid={`admin-doctor-row-${d.id}`}>
                <td className="cf-td"><div className="flex items-center gap-2"><Avatar src={d.photo_url} name={d.name} size="w-9 h-9" /><div><p className="font-bold">{d.name}</p><p className="text-xs text-slate-500">{d.specialization} · {d.email}</p></div></div></td>
                <td className="cf-td">{d.department_name || "—"}</td>
                <td className="cf-td text-xs">{d.qualifications}<br /><span className="text-slate-400">{d.experience_years} yrs · ₹{d.fee}</span></td>
                <td className="cf-td text-xs">{d.schedule ? <>{d.schedule.working_days.map((x) => DAYS[x]).join(", ")}<br /><span className="text-slate-400">{d.schedule.start_time}–{d.schedule.end_time} · {d.schedule.slot_minutes}m</span></> : "Not set"}</td>
                <td className="cf-td text-xs">{d.stats.total} total<br /><span className="text-slate-400">{d.stats.completed || 0} done · {d.stats.cancelled || 0} cancelled</span></td>
                <td className="cf-td space-y-1"><Badge value={d.verification} testid={`doctor-verification-${d.id}`} /><br /><Badge value={d.active ? "active" : "inactive"} /></td>
                <td className="cf-td"><div className="flex flex-wrap gap-1">
                  {d.verification !== "verified" && <button className="cf-btn-primary cf-btn-sm" onClick={() => patch(d, { verification: "verified" }, "Doctor verified")} data-testid={`doctor-verify-${d.id}`}>Verify</button>}
                  <button className="cf-btn-ghost cf-btn-sm" onClick={() => setModal({ type: "edit", d })} data-testid={`doctor-edit-${d.id}`}><Pencil className="w-3.5 h-3.5" /></button>
                  <button className="cf-btn-ghost cf-btn-sm" onClick={() => setModal({ type: "schedule", d })} data-testid={`doctor-schedule-${d.id}`}><Clock className="w-3.5 h-3.5" /></button>
                  <button className={`cf-btn-ghost cf-btn-sm ${d.active ? "text-rose-600" : "text-teal-700"}`} onClick={() => patch(d, { active: !d.active }, d.active ? "Doctor deactivated" : "Doctor activated")} data-testid={`doctor-toggle-${d.id}`}>{d.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}</button>
                </div></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {(modal?.type === "add" || modal?.type === "edit") && <DoctorFormModal doc={modal.d} depts={depts.data || []} onClose={() => setModal(null)} onDone={() => { setModal(null); docs.reload(); }} />}
      {modal?.type === "schedule" && <Modal open wide onClose={() => { setModal(null); docs.reload(); }} title={`${modal.d.name} · schedule`} testid="admin-schedule-modal"><ScheduleEditor doctorId={modal.d.id} /></Modal>}
    </div>
  );
}

export function AdminPatients() {
  const [q, setQ] = useState("");
  const list = useApi(`/patients?q=${encodeURIComponent(q)}`);
  const [add, setAdd] = useState(false);
  return (
    <div>
      <PageHeader title="Patients" subtitle="Search, view profiles, history and authorized medical records." actions={<button className="cf-btn-primary" onClick={() => setAdd(true)} data-testid="add-patient-btn"><Plus className="w-4 h-4" /> Register patient</button>} />
      <Card>
        <div className="relative mb-4 max-w-sm"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="cf-input pl-9" placeholder="Name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} data-testid="patient-search-input" /></div>
        {list.loading ? <Loading /> : list.error ? <ErrorBox message={list.error} /> : list.data.length === 0 ? <Empty title="No patients found" /> : (
          <Table head={["Patient", "Phone", "Gender / DOB", "Source", "Visits", ""]} testid="patients-table">
            {list.data.map((p) => (
              <tr key={p.id} data-testid={`patient-row-${p.id}`}>
                <td className="cf-td"><p className="font-bold">{p.name}</p><p className="text-xs text-slate-500">{p.email || "No email"}</p></td>
                <td className="cf-td">{p.phone}</td><td className="cf-td text-xs">{p.gender || "—"} · {fmtDate(p.dob)}</td>
                <td className="cf-td text-xs capitalize">{p.source?.replace("_", " ")} {p.has_account && <span className="text-teal-700 font-bold">· account</span>}</td>
                <td className="cf-td text-xs">{p.appointment_count} · last {fmtDate(p.last_visit)}</td>
                <td className="cf-td"><Link to={`/admin/patients/${p.id}`} className="cf-btn-outline cf-btn-sm" data-testid={`patient-view-${p.id}`}>View</Link></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {add && <Modal open wide onClose={() => setAdd(false)} title="Register patient" testid="add-patient-modal"><PatientForm onSaved={() => { setAdd(false); list.reload(); }} /></Modal>}
    </div>
  );
}

export function AdminPatientView() {
  const { pid } = useParams();
  const p = useApi(`/patients/${pid}`);
  const [edit, setEdit] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <div>
      <PageHeader title="Patient profile" actions={<><Link to="/admin/patients" className="cf-btn-ghost" data-testid="patient-back-btn">Back</Link><button className="cf-btn-outline" onClick={() => setEdit(true)} data-testid="patient-edit-btn"><Pencil className="w-4 h-4" /> Edit info</button></>} />
      <PatientDetail key={key} pid={pid} role="admin" />
      {edit && p.data && <Modal open wide onClose={() => setEdit(false)} title="Edit patient" testid="edit-patient-modal"><PatientForm initial={p.data} submitLabel="Save changes" onSaved={() => { setEdit(false); p.reload(); setKey(key + 1); }} /></Modal>}
    </div>
  );
}

const StaffModal = ({ onClose, onDone }) => {
  const [f, setF] = useState({ role: "receptionist", name: "", email: "", password: "", phone: "", permissions: Object.keys(PERMS) });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await api.post("/admin/users", f); toast.success("Account created"); onDone(); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Create staff account" description="Doctors are added from the Doctors page." testid="staff-modal">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Role"><select className="cf-input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} data-testid="staff-role"><option value="receptionist">Receptionist</option><option value="admin">Administrator</option></select></Field>
        <Field label="Full name *"><input required className="cf-input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="staff-name" /></Field>
        <Field label="Email *"><input type="email" required className="cf-input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} data-testid="staff-email" /></Field>
        <Field label="Temporary password *"><input required minLength={8} className="cf-input" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} data-testid="staff-password" /></Field>
        {f.role === "receptionist" && <div><p className="cf-label">Permissions</p><div className="grid grid-cols-2 gap-1.5">{Object.entries(PERMS).map(([k, l]) => (
          <label key={k} className="text-xs flex items-center gap-2"><input type="checkbox" checked={f.permissions.includes(k)} onChange={(e) => setF({ ...f, permissions: e.target.checked ? [...f.permissions, k] : f.permissions.filter((x) => x !== k) })} data-testid={`staff-perm-${k}`} /> {l}</label>
        ))}</div></div>}
        <button disabled={busy} className="cf-btn-primary w-full" data-testid="staff-submit">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Create account</button>
      </form>
    </Modal>
  );
};

export function AdminStaff() {
  const [role, setRole] = useState("receptionist");
  const users = useApi(`/admin/users?role=${role}`);
  const logs = useApi("/admin/audit-logs?role=receptionist");
  const [add, setAdd] = useState(false);
  const [perm, setPerm] = useState(null);
  const patch = async (u, body, msg) => { try { await api.patch(`/admin/users/${u.id}`, body); toast.success(msg); users.reload(); setPerm(null); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <div className="space-y-5">
      <PageHeader title="Staff & Users" subtitle="Create receptionist/admin accounts, assign permissions and activate or deactivate users." actions={<button className="cf-btn-primary" onClick={() => setAdd(true)} data-testid="add-staff-btn"><Plus className="w-4 h-4" /> Create account</button>} />
      <Card>
        <div className="flex flex-wrap gap-2 mb-4">{["receptionist", "admin", "doctor", "patient"].map((r) => <button key={r} onClick={() => setRole(r)} className={`cf-btn-sm cf-btn capitalize ${role === r ? "bg-wecare-600 text-white" : "bg-slate-100 text-slate-600"}`} data-testid={`staff-filter-${r}`}>{r}s</button>)}</div>
        {users.loading ? <Loading /> : !users.data?.length ? <Empty /> : (
          <Table head={["Name", "Email", "Permissions", "Status", "Actions"]} testid="staff-table">
            {users.data.map((u) => (
              <tr key={u.id} data-testid={`user-row-${u.id}`}>
                <td className="cf-td font-bold">{u.name}</td><td className="cf-td text-xs">{u.email}</td>
                <td className="cf-td text-xs">{u.role === "receptionist" ? (u.permissions || []).map((p) => PERMS[p]).join(", ") || "None" : "—"}</td>
                <td className="cf-td"><Badge value={u.active ? "active" : "inactive"} testid={`user-status-${u.id}`} /></td>
                <td className="cf-td"><div className="flex gap-1">
                  {u.role === "receptionist" && <button className="cf-btn-ghost cf-btn-sm" onClick={() => setPerm({ u, p: u.permissions || [] })} data-testid={`user-perms-${u.id}`}>Permissions</button>}
                  <button className={`cf-btn-ghost cf-btn-sm ${u.active ? "text-rose-600" : "text-teal-700"}`} onClick={() => patch(u, { active: !u.active }, u.active ? "Deactivated" : "Activated")} data-testid={`user-toggle-${u.id}`}>{u.active ? "Deactivate" : "Activate"}</button>
                </div></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Reception activity" testid="reception-activity">
        {logs.data?.length ? <div className="divide-y">{logs.data.slice(0, 15).map((l) => <div key={l.id} className="py-2 text-sm flex gap-3"><span className="text-xs text-slate-400 w-28 shrink-0">{fmtDateTime(l.created_at)}</span><span className="font-semibold">{l.user_name}</span><span className="text-slate-500 capitalize">{l.action.replace(/_/g, " ")} {l.detail && `· ${l.detail}`}</span></div>)}</div> : <Empty title="No reception activity yet" />}
      </Card>
      {add && <StaffModal onClose={() => setAdd(false)} onDone={() => { setAdd(false); users.reload(); }} />}
      {perm && <Modal open onClose={() => setPerm(null)} title={`Permissions · ${perm.u.name}`} testid="perm-modal">
        <div className="grid gap-2">{Object.entries(PERMS).map(([k, l]) => <label key={k} className="text-sm flex items-center gap-2"><input type="checkbox" checked={perm.p.includes(k)} onChange={(e) => setPerm({ ...perm, p: e.target.checked ? [...perm.p, k] : perm.p.filter((x) => x !== k) })} data-testid={`perm-${k}`} /> {l}</label>)}</div>
        <button className="cf-btn-primary" onClick={() => patch(perm.u, { permissions: perm.p }, "Permissions saved")} data-testid="perm-save-btn">Save permissions</button>
      </Modal>}
    </div>
  );
}

export function AdminDepartments() {
  const depts = useApi("/public/departments");
  const docs = useApi("/admin/doctors");
  const [modal, setModal] = useState(null);
  const [assign, setAssign] = useState("");
  const save = async (e) => {
    e.preventDefault();
    const { id, name, description, location } = modal;
    try {
      if (id) await api.put(`/admin/departments/${id}`, { name, description, location });
      else await api.post("/admin/departments", { name, description, location });
      toast.success("Department saved");
      setModal(null);
      depts.reload();
    } catch (err) { toast.error(errMsg(err)); }
  };
  const remove = async (d) => {
    if (!window.confirm(`Remove ${d.name}?`)) return;
    try { await api.delete(`/admin/departments/${d.id}`); toast.success("Removed"); depts.reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const assignDoc = async (dep) => {
    if (!assign) return;
    try { await api.patch(`/admin/doctors/${assign}`, { department_id: dep.id }); toast.success("Doctor assigned"); setAssign(""); docs.reload(); depts.reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div>
      <PageHeader title="Departments" actions={<button className="cf-btn-primary" onClick={() => setModal({ name: "", description: "", location: "" })} data-testid="add-dept-btn"><Plus className="w-4 h-4" /> New department</button>} />
      {depts.loading ? <Loading /> : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {depts.data.map((d) => {
            const members = (docs.data || []).filter((x) => x.department_id === d.id);
            return (
              <div key={d.id} className="cf-card p-5" data-testid={`dept-card-${d.id}`}>
                <div className="flex items-start gap-2"><div className="flex-1"><p className="font-bold">{d.name}</p><p className="text-xs text-slate-500">{d.description}</p><p className="text-[11px] text-slate-400 mt-0.5">{d.location}</p></div>
                  <button className="cf-btn-ghost px-2" onClick={() => setModal(d)} data-testid={`dept-edit-${d.id}`}><Pencil className="w-4 h-4" /></button>
                  <button className="cf-btn-ghost px-2 text-rose-600" onClick={() => remove(d)} data-testid={`dept-delete-${d.id}`}><Trash2 className="w-4 h-4" /></button></div>
                <div className="flex flex-wrap gap-1 mt-3">{members.length ? members.map((m) => <span key={m.id} className="text-[11px] bg-slate-100 rounded-full px-2 py-0.5">{m.name}</span>) : <span className="text-xs text-slate-400">No doctors</span>}</div>
                <div className="flex gap-2 mt-3">
                  <select className="cf-input h-8 text-xs" value={modal ? "" : assign} onChange={(e) => setAssign(e.target.value)} data-testid={`dept-assign-select-${d.id}`}><option value="">Assign doctor…</option>{(docs.data || []).filter((x) => x.department_id !== d.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                  <button className="cf-btn-outline cf-btn-sm" onClick={() => assignDoc(d)} data-testid={`dept-assign-btn-${d.id}`}>Assign</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {modal && <Modal open onClose={() => setModal(null)} title={modal.id ? "Edit department" : "New department"} testid="dept-modal">
        <form onSubmit={save} className="space-y-3">
          <Field label="Name *"><input required minLength={2} className="cf-input" value={modal.name} onChange={(e) => setModal({ ...modal, name: e.target.value })} data-testid="dept-name" /></Field>
          <Field label="Description"><input className="cf-input" value={modal.description} onChange={(e) => setModal({ ...modal, description: e.target.value })} data-testid="dept-description" /></Field>
          <Field label="Location"><input className="cf-input" value={modal.location} onChange={(e) => setModal({ ...modal, location: e.target.value })} data-testid="dept-location" /></Field>
          <button className="cf-btn-primary w-full" data-testid="dept-save-btn">Save</button>
        </form>
      </Modal>}
    </div>
  );
}

const ChartCard = ({ title, children, testid }) => <Card title={title} testid={testid}><ResponsiveContainer width="100%" height={240}>{children}</ResponsiveContainer></Card>;

export function AdminAnalytics() {
  const an = useApi("/analytics");
  if (an.loading) return <Loading />;
  if (an.error) return <ErrorBox message={an.error} onRetry={an.reload} />;
  const a = an.data;
  return (
    <div className="space-y-5">
      <PageHeader title="Reports & Analytics" subtitle="Calculated live from appointment and patient records (last ~6 months)." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Appointments (period)" value={a.total} icon={CalendarDays} testid="an-total" />
        <StatCard label="Cancellation rate" value={`${a.cancellation_rate}%`} icon={XCircle} tone="rose" testid="an-cancel-rate" />
        <StatCard label="Doctors with bookings" value={a.by_doctor?.length} icon={Stethoscope} tone="teal" />
        <StatCard label="Departments active" value={a.by_department?.length} icon={Activity} tone="violet" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <ChartCard title="Daily appointments (incl. next 6 days)" testid="chart-daily"><BarChart data={a.daily}><CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" /><XAxis dataKey="label" fontSize={10} /><YAxis allowDecimals={false} fontSize={10} /><Tooltip /><Bar dataKey="appointments" fill="#2563eb" radius={[6, 6, 0, 0]} /></BarChart></ChartCard>
        <ChartCard title="Weekly appointments" testid="chart-weekly"><AreaChart data={a.weekly}><CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" /><XAxis dataKey="label" fontSize={10} /><YAxis allowDecimals={false} fontSize={10} /><Tooltip /><Area dataKey="appointments" stroke="#14b8a6" fill="#14b8a633" strokeWidth={2} /></AreaChart></ChartCard>
        <ChartCard title="Monthly appointments vs cancellations" testid="chart-monthly"><BarChart data={a.monthly}><CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" /><XAxis dataKey="label" fontSize={10} /><YAxis allowDecimals={false} fontSize={10} /><Tooltip /><Legend /><Bar dataKey="appointments" fill="#2563eb" radius={[6, 6, 0, 0]} /><Bar dataKey="cancelled" fill="#e11d48" radius={[6, 6, 0, 0]} /></BarChart></ChartCard>
        <ChartCard title="Patient registrations" testid="chart-registrations"><LineChart data={a.registrations}><CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" /><XAxis dataKey="label" fontSize={10} /><YAxis allowDecimals={false} fontSize={10} /><Tooltip /><Line dataKey="patients" stroke="#a78bfa" strokeWidth={3} /></LineChart></ChartCard>
        <ChartCard title="Status breakdown" testid="chart-status"><PieChart><Pie data={a.status} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>{a.status.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /><Legend /></PieChart></ChartCard>
        <ChartCard title="Department performance" testid="chart-departments"><BarChart data={a.by_department} layout="vertical"><CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" /><XAxis type="number" allowDecimals={false} fontSize={10} /><YAxis type="category" dataKey="name" width={110} fontSize={10} /><Tooltip /><Legend /><Bar dataKey="completed" stackId="a" fill="#14b8a6" /><Bar dataKey="cancelled" stackId="a" fill="#e11d48" /><Bar dataKey="total" fill="#2563eb33" /></BarChart></ChartCard>
      </div>
      <Card title="Doctor-wise statistics">
        <Table head={["Doctor", "Total", "Completed", "Cancelled", "Cancel %"]} testid="doctor-stats-table">
          {(a.by_doctor || []).map((d) => <tr key={d.name}><td className="cf-td font-bold">{d.name}</td><td className="cf-td">{d.total}</td><td className="cf-td">{d.completed}</td><td className="cf-td">{d.cancelled}</td><td className="cf-td">{d.total ? Math.round((100 * d.cancelled) / d.total) : 0}%</td></tr>)}
        </Table>
      </Card>
    </div>
  );
}

export function AdminSettings() {
  const s = useApi("/admin/settings");
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const v = f || s.data;
  if (!v) return <Loading />;
  const set = (k, num) => (e) => setF({ ...v, [k]: e.target.type === "checkbox" ? e.target.checked : num ? Number(e.target.value) : e.target.value });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const { key, timezone, ...body } = v;
    try { await api.put("/admin/settings", body); toast.success("Settings saved"); s.reload(); setF(null); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  const txt = [["hospital_name", "Hospital name"], ["phone", "Main phone"], ["emergency_phone", "Emergency number"], ["email", "Contact email"], ["address", "Address"], ["opening_hours", "Operating hours"]];
  return (
    <form onSubmit={save} className="space-y-5">
      <PageHeader title="System settings" actions={<button disabled={busy} className="cf-btn-primary" data-testid="settings-save-btn">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Save settings</button>} />
      <Card title="Hospital information"><div className="grid sm:grid-cols-2 gap-3">{txt.map(([k, l]) => <Field key={k} label={l}><input className="cf-input" value={v[k] || ""} onChange={set(k)} data-testid={`settings-${k}`} /></Field>)}</div></Card>
      <Card title="Appointment configuration"><div className="grid sm:grid-cols-3 gap-3">
        <Field label="Patient cancellation cutoff (hours)"><input type="number" min={0} max={72} className="cf-input" value={v.cancel_cutoff_hours} onChange={set("cancel_cutoff_hours", true)} data-testid="settings-cutoff" /></Field>
        <Field label="Max days in advance"><input type="number" min={1} max={365} className="cf-input" value={v.max_advance_days} onChange={set("max_advance_days", true)} data-testid="settings-advance" /></Field>
        <label className="flex items-center gap-2 text-sm font-semibold mt-6"><input type="checkbox" checked={v.auto_confirm} onChange={set("auto_confirm")} data-testid="settings-auto-confirm" /> Auto-confirm online bookings</label>
      </div><p className="text-xs text-slate-500 mt-2">Timezone: {v.timezone}. User permissions for receptionists are managed under Staff & Users.</p></Card>
      <Card title="Notification settings (in-app only)"><div className="grid gap-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.reminders_enabled} onChange={set("reminders_enabled")} data-testid="settings-reminders" /> Appointment reminders to patients (24h before)</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.notify_admin_on_registration} onChange={set("notify_admin_on_registration")} data-testid="settings-notify-registration" /> Notify admins on new patient registration</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.notify_staff_on_emergency} onChange={set("notify_staff_on_emergency")} data-testid="settings-notify-emergency" /> Alert admins & reception on emergency requests</label>
      </div></Card>
    </form>
  );
}
