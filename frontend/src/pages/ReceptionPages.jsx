import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Hourglass, LogIn, UserPlus, Stethoscope, XCircle, Siren, Search, Plus, ListOrdered, Pencil, History, Loader2, UserX } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, useApi, todayISO, fmtDate } from "@/lib/api";
import { PageHeader, StatCard, Card, Loading, Empty, ErrorBox, Badge, Modal, Table, Avatar } from "@/components/Common";
import AppointmentsTable from "@/components/AppointmentsTable";
import BookingFlow from "@/components/BookingFlow";
import { PatientForm } from "@/components/PatientDetail";

export function ReceptionOverview() {
  const st = useApi("/stats/overview");
  const q = useApi(`/reception/queue?date=${todayISO()}`);
  const nav = useNavigate();
  const s = st.data || {};
  return (
    <div className="space-y-5">
      <PageHeader title="Front desk" subtitle={new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
        actions={<><button className="cf-btn-primary" onClick={() => nav("/reception/walk-in")} data-testid="ro-walkin-btn"><UserPlus className="w-4 h-4" /> Walk-in booking</button><button className="cf-btn-outline" onClick={() => nav("/reception/queue")} data-testid="ro-queue-btn"><ListOrdered className="w-4 h-4" /> Queue</button></>} />
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        <StatCard label="Today's appointments" value={s.today} icon={CalendarDays} testid="rstat-today" />
        <StatCard label="Waiting (not checked in)" value={s.waiting} icon={Hourglass} tone="amber" testid="rstat-waiting" />
        <StatCard label="Checked in" value={s.checked_in} icon={LogIn} tone="violet" testid="rstat-checked-in" />
        <StatCard label="Walk-ins" value={s.walk_ins} icon={UserPlus} tone="teal" testid="rstat-walkins" />
        <StatCard label="Doctors available" value={s.available_doctors} icon={Stethoscope} testid="rstat-doctors" hint="with free slots today" />
        <StatCard label="Cancelled today" value={s.cancelled} icon={XCircle} tone="slate" testid="rstat-cancelled" />
        <StatCard label="Open emergencies" value={s.emergencies_open} icon={Siren} tone="rose" testid="rstat-emergencies" />
      </div>
      <Card title="Today's queue snapshot" action={<button className="text-xs font-bold text-wecare-700" onClick={() => nav("/reception/queue")} data-testid="ro-queue-all">Manage queue</button>}>
        {q.loading ? <Loading /> : q.data?.length ? <div className="divide-y">{q.data.slice(0, 8).map((a) => (
          <div key={a.id} className="py-2.5 flex items-center gap-3 text-sm"><span className="font-mono font-bold text-xs w-12">{a.queue_number}</span><span className="w-12">{a.start_time}</span><span className="font-semibold flex-1">{a.patient_name}</span><span className="text-slate-500 hidden sm:block">{a.doctor_name}</span><Badge value={a.status} /></div>
        ))}</div> : <Empty title="No appointments today" />}
      </Card>
    </div>
  );
}

export function ReceptionWalkIn() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const list = useApi(search ? `/patients?q=${encodeURIComponent(search)}` : null);
  const [patient, setPatient] = useState(null);
  const [newOpen, setNewOpen] = useState(false);
  return (
    <div>
      <PageHeader title="Walk-in booking" subtitle="Same availability rules as online booking. Walk-ins are confirmed instantly and get a queue number." />
      {!patient ? (
        <Card title="1. Find or register the patient" testid="walkin-patient-step">
          <form onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }} className="flex flex-col sm:flex-row gap-2 mb-4">
            <div className="relative flex-1"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="cf-input pl-9" placeholder="Search by name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} data-testid="walkin-search-input" /></div>
            <button className="cf-btn-primary" data-testid="walkin-search-btn">Search</button>
            <button type="button" className="cf-btn-outline" onClick={() => setNewOpen(true)} data-testid="walkin-new-patient-btn"><Plus className="w-4 h-4" /> New patient</button>
          </form>
          {!search ? <Empty title="Search for an existing patient" text="If they are new, register their basic details." /> : list.loading ? <Loading /> : list.data?.length ? (
            <div className="divide-y">{list.data.map((p) => (
              <div key={p.id} className="py-3 flex items-center gap-3" data-testid={`walkin-result-${p.id}`}><Avatar name={p.name} size="w-9 h-9" /><div className="flex-1"><p className="font-bold text-sm">{p.name}</p><p className="text-xs text-slate-500">{p.phone} · {p.gender || "—"} · {p.appointment_count} visits</p></div>
                <button className="cf-btn-primary cf-btn-sm" onClick={() => setPatient(p)} data-testid={`walkin-select-${p.id}`}>Select</button></div>
            ))}</div>
          ) : <Empty title="No match" action={<button className="cf-btn-primary cf-btn-sm" onClick={() => setNewOpen(true)} data-testid="walkin-register-instead">Register new patient</button>} />}
        </Card>
      ) : (
        <div>
          <div className="cf-card p-4 mb-4 flex items-center gap-3" data-testid="walkin-selected-patient"><Avatar name={patient.name} /><div className="flex-1"><p className="font-bold">{patient.name}</p><p className="text-xs text-slate-500">{patient.phone}</p></div><button className="cf-btn-ghost cf-btn-sm" onClick={() => setPatient(null)} data-testid="walkin-change-patient">Change patient</button></div>
          <BookingFlow patientId={patient.id} patientName={patient.name} walkIn />
        </div>
      )}
      {newOpen && <Modal open wide onClose={() => setNewOpen(false)} title="Register new patient" testid="walkin-new-modal"><PatientForm onSaved={(p) => { setNewOpen(false); setPatient(p); }} /></Modal>}
    </div>
  );
}

export function ReceptionQueue() {
  const [date, setDate] = useState(todayISO());
  const [doctor, setDoctor] = useState("");
  const docs = useApi("/public/doctors");
  const q = useApi(`/reception/queue?date=${date}${doctor ? `&doctor_id=${doctor}` : ""}`);
  const [busy, setBusy] = useState(null);
  const act = async (a, status) => {
    setBusy(a.id);
    try { await api.post(`/appointments/${a.id}/status`, { status }); toast.success(status === "checked_in" ? `${a.patient_name} checked in` : "Updated"); q.reload(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  };
  const groups = [["Waiting to check in", ["pending", "confirmed"]], ["Checked in / with doctor", ["checked_in"]], ["Done", ["completed", "no_show"]]];
  return (
    <div>
      <PageHeader title="Queue & check-in" actions={<>
        <input type="date" className="cf-input w-auto" value={date} onChange={(e) => setDate(e.target.value)} data-testid="queue-date" />
        <select className="cf-input w-auto" value={doctor} onChange={(e) => setDoctor(e.target.value)} data-testid="queue-doctor"><option value="">All doctors</option>{(docs.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></>} />
      {q.loading ? <Loading /> : q.error ? <ErrorBox message={q.error} /> : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {groups.map(([title, sts]) => {
            const items = q.data.filter((a) => sts.includes(a.status));
            return (
              <Card key={title} title={`${title} (${items.length})`} testid={`queue-col-${sts[0]}`}>
                {items.length ? <div className="space-y-2">{items.map((a) => (
                  <div key={a.id} className="rounded-xl border border-slate-200 p-3" data-testid={`queue-item-${a.code}`}>
                    <div className="flex items-center gap-2"><span className="font-mono font-extrabold text-wecare-700">{a.queue_number}</span><span className="text-sm font-bold flex-1">{a.patient_name}</span><Badge value={a.status} /></div>
                    <p className="text-xs text-slate-500 mt-1">{a.start_time} · {a.doctor_name} · {a.source?.replace("_", " ")}</p>
                    {a.status === "pending" && <button disabled={busy === a.id} className="cf-btn-outline cf-btn-sm mt-2" onClick={() => act(a, "confirmed")} data-testid={`queue-confirm-${a.code}`}>Confirm</button>}
                    {a.status === "confirmed" && <div className="flex gap-1 mt-2"><button disabled={busy === a.id} className="cf-btn-primary cf-btn-sm" onClick={() => act(a, "checked_in")} data-testid={`queue-checkin-${a.code}`}>{busy === a.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />} Check in</button>
                      <button disabled={busy === a.id} className="cf-btn-ghost cf-btn-sm" onClick={() => act(a, "no_show")} data-testid={`queue-noshow-${a.code}`}><UserX className="w-3.5 h-3.5" /> No-show</button></div>}
                  </div>
                ))}</div> : <Empty title="Empty" />}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ReceptionAppointments() {
  return <div><PageHeader title="Appointments" subtitle="Operational view: confirm, check in, cancel or reschedule." /><AppointmentsTable role="receptionist" /></div>;
}

export function ReceptionPatients() {
  const [q, setQ] = useState("");
  const list = useApi(`/patients?q=${encodeURIComponent(q)}`);
  const [modal, setModal] = useState(null);
  return (
    <div>
      <PageHeader title="Patients" subtitle="Basic registration details only — clinical records are restricted." actions={<button className="cf-btn-primary" onClick={() => setModal({ type: "new" })} data-testid="rp-new-btn"><Plus className="w-4 h-4" /> Register patient</button>} />
      <Card>
        <div className="relative mb-4 max-w-sm"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="cf-input pl-9" placeholder="Name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} data-testid="rp-search" /></div>
        {list.loading ? <Loading /> : list.data?.length ? (
          <Table head={["Patient", "Phone", "Registered", "Visits", "Actions"]} testid="rp-table">
            {list.data.map((p) => <tr key={p.id} data-testid={`rp-row-${p.id}`}><td className="cf-td font-bold">{p.name}</td><td className="cf-td">{p.phone}</td><td className="cf-td text-xs">{fmtDate(p.created_at)} · {p.source?.replace("_", " ")}</td><td className="cf-td">{p.appointment_count}</td>
              <td className="cf-td"><div className="flex gap-1"><button className="cf-btn-ghost cf-btn-sm" onClick={() => setModal({ type: "edit", p })} data-testid={`rp-edit-${p.id}`}><Pencil className="w-3.5 h-3.5" /> Edit</button>
                <button className="cf-btn-ghost cf-btn-sm" onClick={() => setModal({ type: "history", p })} data-testid={`rp-history-${p.id}`}><History className="w-3.5 h-3.5" /> History</button></div></td></tr>)}
          </Table>
        ) : <Empty title="No patients found" />}
      </Card>
      {modal?.type === "new" && <Modal open wide onClose={() => setModal(null)} title="Register patient" testid="rp-new-modal"><PatientForm onSaved={() => { setModal(null); list.reload(); }} /></Modal>}
      {modal?.type === "edit" && <EditPatient p={modal.p} onClose={() => setModal(null)} onDone={() => { setModal(null); list.reload(); }} />}
      {modal?.type === "history" && <Modal open wide onClose={() => setModal(null)} title={`Appointment history · ${modal.p.name}`} testid="rp-history-modal"><AppointmentsTable role="receptionist" compact initial={{ patient_id: modal.p.id }} /></Modal>}
    </div>
  );
}

const EditPatient = ({ p, onClose, onDone }) => {
  const full = useApi(`/patients/${p.id}`);
  return <Modal open wide onClose={onClose} title={`Edit ${p.name}`} testid="rp-edit-modal">{full.data ? <PatientForm initial={full.data} submitLabel="Save changes" onSaved={onDone} /> : <Loading />}</Modal>;
};
