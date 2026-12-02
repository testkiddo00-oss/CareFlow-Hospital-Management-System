import { useState } from "react";
import { Link } from "react-router-dom";
import { Search, Eye, X, Check, CalendarClock, LogIn, CheckCheck, UserX, Loader2, FileText } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, useApi, fmtDate, fmtDateTime, todayISO } from "@/lib/api";
import { Badge, Empty, Loading, ErrorBox, Modal, Field, Table, Avatar } from "@/components/Common";
import { SlotPicker } from "@/components/BookingFlow";

const STATUSES = ["pending", "confirmed", "checked_in", "completed", "cancelled", "rejected", "no_show"];

const ACTIONS = {
  patient: { cancel: ["pending", "confirmed"] },
  doctor: { confirmed: ["pending"], rejected: ["pending"], completed: ["confirmed", "checked_in"], no_show: ["confirmed"], reschedule: ["pending", "confirmed"] },
  receptionist: { confirmed: ["pending"], checked_in: ["confirmed"], no_show: ["confirmed"], reschedule: ["pending", "confirmed"], cancel: ["pending", "confirmed"] },
  admin: { confirmed: ["pending"], rejected: ["pending"], checked_in: ["confirmed"], completed: ["confirmed", "checked_in"], reschedule: ["pending", "confirmed"], cancel: ["pending", "confirmed"] },
};
const BTN = {
  confirmed: [Check, "Accept", "text-teal-700 hover:bg-teal-50"], rejected: [X, "Reject", "text-rose-600 hover:bg-rose-50"],
  checked_in: [LogIn, "Check in", "text-violet-700 hover:bg-violet-50"], completed: [CheckCheck, "Complete", "text-teal-700 hover:bg-teal-50"],
  no_show: [UserX, "No-show", "text-slate-600 hover:bg-slate-100"], reschedule: [CalendarClock, "Reschedule", "text-wecare-700 hover:bg-wecare-50"],
  cancel: [X, "Cancel", "text-rose-600 hover:bg-rose-50"],
};

const Details = ({ a, onClose }) => (
  <Modal open onClose={onClose} title={`Appointment ${a.code}`} testid="appointment-details-modal">
    <div className="grid grid-cols-2 gap-3 text-sm">
      <div><p className="text-[11px] text-slate-500">Patient</p><p className="font-bold">{a.patient_name}</p></div>
      <div><p className="text-[11px] text-slate-500">Doctor</p><p className="font-bold">{a.doctor_name}</p></div>
      <div><p className="text-[11px] text-slate-500">Date & time</p><p className="font-bold">{fmtDate(a.date)} · {a.start_time}–{a.end_time}</p></div>
      <div><p className="text-[11px] text-slate-500">Status</p><Badge value={a.status} /></div>
      <div><p className="text-[11px] text-slate-500">Source / Queue</p><p className="font-bold capitalize">{a.source?.replace("_", " ")} · {a.queue_number}</p></div>
      <div><p className="text-[11px] text-slate-500">Department</p><p className="font-bold">{a.department_name}</p></div>
      {a.reason && <div className="col-span-2"><p className="text-[11px] text-slate-500">Reason</p><p>{a.reason}</p></div>}
      {a.cancel_reason && <div className="col-span-2"><p className="text-[11px] text-slate-500">Cancellation reason</p><p>{a.cancel_reason}</p></div>}
    </div>
    <div>
      <p className="text-xs font-bold text-slate-600 mb-2">Status history</p>
      <ol className="border-l-2 border-wecare-100 pl-4 space-y-2">
        {(a.history || []).map((h, i) => (
          <li key={i} className="text-xs"><Badge value={h.status} /> <span className="text-slate-500">by {h.by} · {fmtDateTime(h.at)}</span>{h.note && <p className="text-slate-600 mt-0.5">{h.note}</p>}</li>
        ))}
      </ol>
    </div>
  </Modal>
);

const CancelModal = ({ a, onClose, onDone }) => {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await api.post(`/appointments/${a.id}/cancel`, { reason });
      toast.success("Appointment cancelled");
      onDone();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Cancel appointment?" description={`${a.code} · ${fmtDate(a.date)} at ${a.start_time}`} testid="cancel-modal">
      <Field label="Reason for cancellation *"><textarea rows={3} className="cf-input h-auto py-2" value={reason} onChange={(e) => setReason(e.target.value)} data-testid="cancel-reason-input" /></Field>
      <div className="flex justify-end gap-2"><button className="cf-btn-ghost" onClick={onClose} data-testid="cancel-modal-close">Keep appointment</button>
        <button disabled={busy || reason.trim().length < 3} className="cf-btn-danger" onClick={go} data-testid="cancel-confirm-btn">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Cancel appointment</button></div>
    </Modal>
  );
};

const RescheduleModal = ({ a, onClose, onDone }) => {
  const [date, setDate] = useState(a.date < todayISO() ? todayISO() : a.date);
  const [slot, setSlot] = useState(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await api.post(`/appointments/${a.id}/reschedule`, { date, start_time: slot.start });
      toast.success("Appointment rescheduled");
      onDone();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} wide title={`Reschedule ${a.code}`} description={`${a.patient_name} with ${a.doctor_name} — currently ${fmtDate(a.date)} ${a.start_time}`} testid="reschedule-modal">
      <SlotPicker doctorId={a.doctor_id} date={date} setDate={setDate} value={slot} onChange={setSlot} exclude={a.id} />
      <div className="flex justify-end"><button disabled={!slot || busy} className="cf-btn-primary" onClick={go} data-testid="reschedule-confirm-btn">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Move to {slot?.start || "…"}</button></div>
    </Modal>
  );
};

export default function AppointmentsTable({ role, initial = {}, compact = false, title }) {
  const [f, setF] = useState({ q: "", status: "", date_from: "", date_to: "", doctor_id: "", department_id: "", ...initial });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const list = useApi(`/appointments?${qs}`);
  const doctors = useApi(role === "admin" || role === "receptionist" ? "/public/doctors" : null);
  const depts = useApi(role === "admin" || role === "receptionist" ? "/public/departments" : null);
  const [modal, setModal] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const act = async (a, action) => {
    if (action === "cancel" || action === "reschedule") return setModal({ type: action, a });
    setBusyId(a.id);
    try {
      await api.post(`/appointments/${a.id}/status`, { status: action });
      toast.success(`Marked ${action.replace("_", " ")}`);
      list.reload();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusyId(null);
    }
  };
  const done = () => { setModal(null); list.reload(); };

  return (
    <div className="cf-card p-5" data-testid="appointments-table-card">
      {title && <h2 className="text-base md:text-lg font-bold mb-3">{title}</h2>}
      {!compact && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 mb-4">
          <div className="relative lg:col-span-2"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="cf-input pl-9" placeholder="Search patient, doctor or ID" value={f.q} onChange={set("q")} data-testid="appt-search-input" /></div>
          <select className="cf-input" value={f.status} onChange={set("status")} data-testid="appt-status-filter"><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select>
          <input type="date" className="cf-input" value={f.date_from} onChange={set("date_from")} data-testid="appt-date-from" title="From date" />
          <input type="date" className="cf-input" value={f.date_to} onChange={set("date_to")} data-testid="appt-date-to" title="To date" />
          {doctors.data && <select className="cf-input" value={f.doctor_id} onChange={set("doctor_id")} data-testid="appt-doctor-filter"><option value="">All doctors</option>{doctors.data.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}
          {depts.data && <select className="cf-input" value={f.department_id} onChange={set("department_id")} data-testid="appt-dept-filter"><option value="">All departments</option>{depts.data.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}
        </div>
      )}
      {list.loading ? <Loading /> : list.error ? <ErrorBox message={list.error} onRetry={list.reload} /> : list.data.length === 0 ? <Empty title="No appointments found" /> : (
        <Table head={["ID", role === "patient" ? "Doctor" : "Patient", role === "doctor" || role === "patient" ? "Department" : "Doctor", "Date & time", "Status", "Actions"]} testid="appointments-table">
          {list.data.map((a) => (
            <tr key={a.id} data-testid={`appt-row-${a.code}`} className="hover:bg-slate-50/60">
              <td className="cf-td font-mono text-xs font-bold">{a.code}<span className="block text-[10px] text-slate-400 font-sans">{a.queue_number} · {a.source?.replace("_", " ")}</span></td>
              <td className="cf-td"><div className="flex items-center gap-2">{role === "patient" && <Avatar src={a.doctor_photo} name={a.doctor_name} size="w-8 h-8" />}<span className="font-semibold">{role === "patient" ? a.doctor_name : a.patient_name}</span></div></td>
              <td className="cf-td">{role === "doctor" || role === "patient" ? a.department_name : a.doctor_name}</td>
              <td className="cf-td whitespace-nowrap">{fmtDate(a.date)}<span className="block text-xs text-slate-500">{a.start_time} – {a.end_time}</span></td>
              <td className="cf-td"><Badge value={a.status} testid={`appt-status-${a.code}`} /></td>
              <td className="cf-td">
                <div className="flex flex-wrap gap-1">
                  <button className="cf-btn-ghost cf-btn-sm" onClick={() => setModal({ type: "view", a })} data-testid={`appt-view-${a.code}`}><Eye className="w-3.5 h-3.5" /></button>
                  {role === "doctor" && <Link to={`/doctor/patients/${a.patient_id}`} className="cf-btn-ghost cf-btn-sm" data-testid={`appt-record-${a.code}`}><FileText className="w-3.5 h-3.5" /> Record</Link>}
                  {Object.entries(ACTIONS[role]).filter(([, from]) => from.includes(a.status)).map(([k]) => {
                    const [I, label, cls] = BTN[k];
                    return <button key={k} disabled={busyId === a.id} className={`cf-btn cf-btn-sm ${cls}`} onClick={() => act(a, k)} data-testid={`appt-${k}-${a.code}`}><I className="w-3.5 h-3.5" /> {label}</button>;
                  })}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}
      {modal?.type === "view" && <Details a={modal.a} onClose={() => setModal(null)} />}
      {modal?.type === "cancel" && <CancelModal a={modal.a} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === "reschedule" && <RescheduleModal a={modal.a} onClose={() => setModal(null)} onDone={done} />}
    </div>
  );
}
