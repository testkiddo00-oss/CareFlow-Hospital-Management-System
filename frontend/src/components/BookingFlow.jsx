import { useEffect, useState } from "react";
import { Search, CalendarDays, Clock, CheckCircle2, Loader2, ArrowLeft, Stethoscope, GraduationCap, Building2, IndianRupee } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, useApi, todayISO, fmtDate } from "@/lib/api";
import { Avatar, Empty, Loading, ErrorBox, Field } from "@/components/Common";

export const SlotPicker = ({ doctorId, date, setDate, value, onChange, exclude }) => {
  const [slots, setSlots] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!doctorId || !date) { return; }
    setSlots(null);
    setErr("");
    api.get(`/doctors/${doctorId}/slots`, { params: { date, exclude } }).then((r) => setSlots(r.data.slots)).catch((e) => setErr(errMsg(e)));
  }, [doctorId, date, exclude]);
  return (
    <div className="space-y-3">
      <Field label="Appointment date"><input type="date" min={todayISO()} className="cf-input max-w-xs" value={date} onChange={(e) => { setDate(e.target.value); onChange(null); }} data-testid="slot-date-input" /></Field>
      {err ? <ErrorBox message={err} /> : slots === null ? <Loading label="Checking doctor's schedule…" /> : slots.length === 0 ? (
        <Empty title="No available slots on this date" text="The doctor is off, on holiday, fully booked, or the remaining times have passed. Try another date." />
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-2" data-testid="slot-grid">
          {slots.map((s) => (
            <button type="button" key={s.start} onClick={() => onChange(s)} data-testid={`slot-${s.start.replace(":", "")}`}
              className={`h-10 rounded-xl border text-sm font-semibold transition-colors ${value?.start === s.start ? "bg-wecare-600 text-white border-wecare-600" : "bg-white border-slate-200 hover:border-wecare-300 hover:bg-wecare-50"}`}>
              {s.start}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const DoctorCard = ({ d, onSelect }) => (
  <div className="wecare-card p-4 flex flex-col" data-testid={`doctor-card-${d.id}`}>
    <div className="flex gap-3">
      <Avatar src={d.photo_url} name={d.name} size="w-14 h-14" />
      <div className="min-w-0">
        <p className="font-bold text-slate-900 truncate">{d.name}</p>
        <p className="text-xs text-wecare-600 font-semibold">{d.specialization}</p>
        <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5"><Building2 className="w-3 h-3" /> {d.department_name}</p>
      </div>
    </div>
    <div className="text-[11px] text-slate-500 mt-3 space-y-1 flex-1">
      <p className="flex items-center gap-1.5"><GraduationCap className="w-3.5 h-3.5" /> {d.qualifications}</p>
      <p className="flex items-center gap-1.5"><Stethoscope className="w-3.5 h-3.5" /> {d.experience_years}+ years experience</p>
      <p className="flex items-center gap-1.5"><IndianRupee className="w-3.5 h-3.5" /> Consultation ₹{d.fee}</p>
      {d.available_slots != null && <p className="text-teal-700 font-bold">{d.available_slots} slots free · next {d.next_slot}</p>}
    </div>
    <button onClick={() => onSelect(d)} className="cf-btn-primary cf-btn-sm mt-3" data-testid={`doctor-select-${d.id}`}>Select & view slots</button>
  </div>
);

const DoctorSearch = ({ onSelect }) => {
  const depts = useApi("/public/departments");
  const [f, setF] = useState({ q: "", department_id: "", specialization: "", date: "", time: "" });
  const [applied, setApplied] = useState(f);
  const qs = new URLSearchParams(Object.entries(applied).filter(([, v]) => v)).toString();
  const docs = useApi(`/public/doctors?${qs}`);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); setApplied(f); }} className="cf-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end mb-5" data-testid="doctor-search-form">
        <Field label="Doctor or specialty" className="lg:col-span-2">
          <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="cf-input pl-9" placeholder="e.g. Chen, Cardiologist" value={f.q} onChange={set("q")} data-testid="doctor-search-input" /></div>
        </Field>
        <Field label="Department">
          <select className="cf-input" value={f.department_id} onChange={set("department_id")} data-testid="doctor-dept-filter">
            <option value="">All departments</option>{(depts.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
        <Field label="Available on"><input type="date" min={todayISO()} className="cf-input" value={f.date} onChange={set("date")} data-testid="doctor-date-filter" /></Field>
        <Field label="From time"><input type="time" className="cf-input" value={f.time} onChange={set("time")} disabled={!f.date} data-testid="doctor-time-filter" /></Field>
        <button className="cf-btn-primary" data-testid="doctor-search-btn"><Search className="w-4 h-4" /> Search</button>
      </form>
      {docs.loading ? <Loading /> : docs.error ? <ErrorBox message={docs.error} onRetry={docs.reload} /> : docs.data.length === 0 ? (
        <Empty title="No doctors match" text="Try clearing filters or choosing another date." />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="doctor-results">{docs.data.map((d) => <DoctorCard key={d.id} d={d} onSelect={(x) => onSelect(x, applied.date)} />)}</div>
      )}
    </div>
  );
};

export default function BookingFlow({ patientId, patientName, walkIn = false, onDone }) {
  const [step, setStep] = useState(1);
  const [doctor, setDoctor] = useState(null);
  const [date, setDate] = useState(todayISO());
  const [slot, setSlot] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const confirm = async () => {
    setBusy(true);
    try {
      const r = await api.post("/appointments", { doctor_id: doctor.id, date, start_time: slot.start, reason, patient_id: patientId, walk_in: walkIn });
      setResult(r.data);
      toast.success(`Appointment ${r.data.code} created`);
      onDone && onDone(r.data);
    } catch (e) {
      toast.error(errMsg(e));
      if (e.response?.status === 409) { setSlot(null); setStep(2); }
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="cf-card p-8 text-center max-w-lg mx-auto fade-up" data-testid="booking-success">
        <CheckCircle2 className="w-12 h-12 text-teal-600 mx-auto" />
        <h2 className="text-xl font-extrabold mt-3">Appointment {result.status === "pending" ? "requested" : "confirmed"}</h2>
        <p className="text-sm text-slate-500 mt-1">{result.status === "pending" ? "The doctor will review and confirm your request. You'll get a notification." : "The slot is reserved."}</p>
        <div className="grid grid-cols-2 gap-3 mt-6 text-left">
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] text-slate-500">Appointment ID</p><p className="font-extrabold" data-testid="booking-success-code">{result.code}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] text-slate-500">Queue number</p><p className="font-extrabold" data-testid="booking-success-queue">{result.queue_number}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] text-slate-500">Doctor</p><p className="font-bold text-sm">{result.doctor_name}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-[11px] text-slate-500">When</p><p className="font-bold text-sm">{fmtDate(result.date)} · {result.start_time}</p></div>
        </div>
        <button className="cf-btn-outline mt-6" onClick={() => { setResult(null); setStep(1); setDoctor(null); setSlot(null); setReason(""); }} data-testid="booking-new-btn">Book another</button>
      </div>
    );
  }

  const steps = ["Doctor", "Date & slot", "Reason", "Review"];
  return (
    <div>
      <ol className="flex flex-wrap gap-2 mb-5" data-testid="booking-steps">
        {steps.map((s, i) => (
          <li key={s} className={`px-3 py-1.5 rounded-full text-xs font-bold border ${step === i + 1 ? "bg-wecare-600 text-white border-wecare-600" : step > i + 1 ? "bg-teal-50 text-teal-700 border-teal-200" : "bg-white text-slate-500 border-slate-200"}`}>{i + 1}. {s}</li>
        ))}
      </ol>
      {step > 1 && doctor && (
        <div className="cf-card p-4 mb-4 flex items-center gap-3">
          <button className="cf-btn-ghost px-2" onClick={() => setStep(step - 1)} data-testid="booking-back-btn"><ArrowLeft className="w-4 h-4" /></button>
          <Avatar src={doctor.photo_url} name={doctor.name} />
          <div className="min-w-0"><p className="font-bold text-sm">{doctor.name}</p><p className="text-xs text-slate-500">{doctor.specialization} · {doctor.department_name}</p></div>
          {slot && <span className="ml-auto text-xs font-bold text-wecare-700 bg-wecare-50 rounded-full px-3 py-1">{fmtDate(date)} · {slot.start}</span>}
        </div>
      )}
      {step === 1 && <DoctorSearch onSelect={(d, dt) => { setDoctor(d); if (dt) setDate(dt); setSlot(null); setStep(2); }} />}
      {step === 2 && (
        <div className="cf-card p-5">
          <SlotPicker doctorId={doctor.id} date={date} setDate={setDate} value={slot} onChange={setSlot} />
          <button disabled={!slot} onClick={() => setStep(3)} className="cf-btn-primary mt-5" data-testid="booking-slot-next-btn"><Clock className="w-4 h-4" /> Continue</button>
        </div>
      )}
      {step === 3 && (
        <div className="cf-card p-5 max-w-2xl">
          <Field label="Reason for consultation *"><textarea rows={4} className="cf-input h-auto py-2" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Briefly describe symptoms or purpose of visit" data-testid="booking-reason-input" /></Field>
          <button disabled={reason.trim().length < 3} onClick={() => setStep(4)} className="cf-btn-primary mt-4" data-testid="booking-reason-next-btn">Review booking</button>
        </div>
      )}
      {step === 4 && (
        <div className="cf-card p-5 max-w-2xl" data-testid="booking-review">
          <h3 className="font-bold mb-3">Review details</h3>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            {patientName && <><dt className="text-slate-500">Patient</dt><dd className="font-semibold">{patientName}</dd></>}
            <dt className="text-slate-500">Doctor</dt><dd className="font-semibold">{doctor.name}</dd>
            <dt className="text-slate-500">Department</dt><dd className="font-semibold">{doctor.department_name}</dd>
            <dt className="text-slate-500">Date</dt><dd className="font-semibold flex items-center gap-1"><CalendarDays className="w-4 h-4" /> {fmtDate(date)}</dd>
            <dt className="text-slate-500">Time</dt><dd className="font-semibold">{slot.start} – {slot.end}</dd>
            <dt className="text-slate-500">Fee</dt><dd className="font-semibold">₹{doctor.fee} (pay at hospital)</dd>
            <dt className="text-slate-500">Reason</dt><dd className="font-semibold">{reason}</dd>
          </dl>
          <p className="text-[11px] text-slate-500 mt-4">Not for emergencies — if this is urgent, use the Emergency button or call the ER line.</p>
          <button disabled={busy} onClick={confirm} className="cf-btn-primary mt-4" data-testid="booking-confirm-btn">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Confirm appointment</button>
        </div>
      )}
    </div>
  );
}
