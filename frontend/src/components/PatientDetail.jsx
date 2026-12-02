import { useState } from "react";
import { Link } from "react-router-dom";
import { Pill, FileText, NotebookPen, Printer, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, useApi, fmtDate, fmtDateTime } from "@/lib/api";
import { PageHeader, Card, Avatar, Loading, Empty, ErrorBox, Badge, Field, Modal } from "@/components/Common";

export function RxCard({ rx }) {
  const openPdf = () => {
    window.open(`${api.defaults.baseURL}/prescriptions/${rx.id}/pdf`, "_blank");
  };
  const printPdf = async () => {
    try {
      const r = await api.get(`/prescriptions/${rx.id}/pdf`, { responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const iframe = document.createElement("iframe");
      iframe.style.display = "none";
      iframe.src = url;
      document.body.appendChild(iframe);
      iframe.onload = () => { iframe.contentWindow.focus(); iframe.contentWindow.print(); };
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="cf-card p-4 space-y-2" data-testid={`rx-card-${rx.id}`}>
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center"><Pill className="w-5 h-5" /></span>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-sm">{rx.code}</p>
          <p className="text-xs text-slate-500">{rx.diagnosis} · {fmtDate(rx.date)}</p>
        </div>
        <div className="flex gap-2">
          <button className="cf-btn-outline cf-btn-sm" onClick={openPdf} data-testid={`rx-pdf-${rx.id}`}>PDF</button>
          <button className="cf-btn-ghost cf-btn-sm" onClick={printPdf} data-testid={`rx-print-${rx.id}`}><Printer className="w-4 h-4" /></button>
        </div>
      </div>
      {rx.medicines?.length ? (
        <ul className="text-sm space-y-1 pl-1">
          {rx.medicines.map((m, i) => (
            <li key={i} className="text-slate-700"><span className="font-semibold">{m.name}</span> — {m.dosage}, {m.frequency}, {m.duration}{m.instructions ? ` (${m.instructions})` : ""}</li>
          ))}
        </ul>
      ) : null}
      {rx.notes ? <p className="text-xs text-slate-500">{rx.notes}</p> : null}
    </div>
  );
}

export function ReportRow({ r }) {
  const download = async () => {
    try {
      const res = await api.get(`/reports/${r.id}/file`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = r.file?.filename || "report";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3" data-testid={`report-row-${r.id}`}>
      <span className="w-9 h-9 rounded-xl bg-wecare-50 text-wecare-600 flex items-center justify-center"><FileText className="w-4 h-4" /></span>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-sm truncate">{r.title}</p>
        <p className="text-xs text-slate-500">{r.report_type} · {fmtDate(r.created_at)}{r.doctor_name ? ` · ${r.doctor_name}` : ""}</p>
      </div>
      {r.file ? <button className="cf-btn-outline cf-btn-sm" onClick={download} data-testid={`report-download-${r.id}`}><Download className="w-4 h-4" /></button> : <span className="text-xs text-slate-400">No file</span>}
    </div>
  );
}

export function NoteCard({ n }) {
  return (
    <div className="cf-card p-4 space-y-1" data-testid={`note-card-${n.id}`}>
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <NotebookPen className="w-3.5 h-3.5" />
        <span>{fmtDateTime(n.created_at)}</span>
        {n.doctor_name ? <span>· {n.doctor_name}</span> : null}
        {n.visible_to_patient ? <Badge value="shared" /> : null}
      </div>
      <p className="text-sm font-semibold">{n.note}</p>
      {n.observations ? <p className="text-xs text-slate-500">{n.observations}</p> : null}
    </div>
  );
}

export function PatientForm({ initial, submitLabel = "Register patient", onSaved }) {
  const [f, setF] = useState(initial || { name: "", phone: "", email: "", dob: "", gender: "", address: "", emergency_contact: { name: "", phone: "", relation: "" } });
  const [busy, setBusy] = useState(false);
  const v = f;
  const set = (k) => (e) => setF({ ...v, [k]: e.target.value });
  const setEc = (k) => (e) => setF({ ...v, emergency_contact: { ...(v.emergency_contact || {}), [k]: e.target.value } });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = {
      name: v.name?.trim(),
      phone: v.phone?.trim(),
      email: v.email || null,
      dob: v.dob || null,
      gender: v.gender || null,
      address: v.address || "",
      emergency_contact: v.emergency_contact || { name: "", phone: "", relation: "" },
    };
    try {
      let res;
      if (initial?.id) {
        await api.put(`/patients/${initial.id}`, body);
        res = { data: { ...initial, ...body } };
      } else {
        res = await api.post("/patients", body);
      }
      toast.success(initial?.id ? "Patient updated" : "Patient registered");
      onSaved?.(res?.data || { ...body, id: initial?.id });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  const ec = v.emergency_contact || {};
  return (
    <form onSubmit={submit} className="space-y-4" data-testid="patient-form">
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Full name *"><input required minLength={2} className="cf-input" value={v.name || ""} onChange={set("name")} data-testid="pf-name" /></Field>
        <Field label="Phone *"><input required className="cf-input" value={v.phone || ""} onChange={set("phone")} data-testid="pf-phone" /></Field>
        <Field label="Email"><input type="email" className="cf-input" value={v.email || ""} onChange={set("email")} data-testid="pf-email" /></Field>
        <Field label="Date of birth"><input type="date" className="cf-input" value={v.dob || ""} onChange={set("dob")} data-testid="pf-dob" /></Field>
        <Field label="Gender"><select className="cf-input" value={v.gender || ""} onChange={set("gender")} data-testid="pf-gender"><option value="">-</option><option>Female</option><option>Male</option><option>Other</option></select></Field>
        <Field label="Address"><input className="cf-input" value={v.address || ""} onChange={set("address")} data-testid="pf-address" /></Field>
      </div>
      <Card title="Emergency contact">
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Name"><input className="cf-input" value={ec.name || ""} onChange={setEc("name")} data-testid="pf-ec-name" /></Field>
          <Field label="Phone"><input className="cf-input" value={ec.phone || ""} onChange={setEc("phone")} data-testid="pf-ec-phone" /></Field>
          <Field label="Relation"><input className="cf-input" value={ec.relation || ""} onChange={setEc("relation")} data-testid="pf-ec-relation" /></Field>
        </div>
      </Card>
      <button disabled={busy} className="cf-btn-primary" data-testid="pf-save">{busy && <Loader2 className="w-4 h-4 animate-spin" />} {submitLabel}</button>
    </form>
  );
}

export function RxForm({ patientId, onSaved }) {
  const [diagnosis, setDiagnosis] = useState("");
  const [notes, setNotes] = useState("");
  const [meds, setMeds] = useState([{ name: "", dosage: "", frequency: "", duration: "", instructions: "" }]);
  const [busy, setBusy] = useState(false);
  const updateMed = (i, k, val) => setMeds((m) => m.map((x, idx) => idx === i ? { ...x, [k]: val } : x));
  const addMed = () => setMeds((m) => [...m, { name: "", dosage: "", frequency: "", duration: "", instructions: "" }]);
  const removeMed = (i) => setMeds((m) => m.filter((_, idx) => idx !== i));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/prescriptions", { patient_id: patientId, diagnosis, medicines: meds, notes });
      toast.success("Prescription created");
      setDiagnosis(""); setNotes(""); setMeds([{ name: "", dosage: "", frequency: "", duration: "", instructions: "" }]);
      onSaved?.();
    } catch (err) { toast.error(errMsg(err)); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3" data-testid="rx-form">
      <Field label="Diagnosis *"><input required className="cf-input" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} data-testid="rx-diagnosis" /></Field>
      <div className="space-y-2">
        <div className="flex items-center justify-between"><p className="text-sm font-bold">Medicines</p><button type="button" className="cf-btn-ghost cf-btn-sm" onClick={addMed} data-testid="rx-add-med">+ Add</button></div>
        {meds.map((m, i) => (
          <div key={i} className="grid sm:grid-cols-5 gap-2 border border-slate-200 rounded-xl p-2">
            <input required placeholder="Name" className="cf-input" value={m.name} onChange={(e) => updateMed(i, "name", e.target.value)} data-testid={`rx-med-name-${i}`} />
            <input required placeholder="Dosage" className="cf-input" value={m.dosage} onChange={(e) => updateMed(i, "dosage", e.target.value)} />
            <input required placeholder="Frequency" className="cf-input" value={m.frequency} onChange={(e) => updateMed(i, "frequency", e.target.value)} />
            <input required placeholder="Duration" className="cf-input" value={m.duration} onChange={(e) => updateMed(i, "duration", e.target.value)} />
            <div className="flex gap-2">
              <input placeholder="Instructions" className="cf-input flex-1" value={m.instructions} onChange={(e) => updateMed(i, "instructions", e.target.value)} />
              {meds.length > 1 && <button type="button" className="cf-btn-ghost cf-btn-sm" onClick={() => removeMed(i)}>×</button>}
            </div>
          </div>
        ))}
      </div>
      <Field label="Notes"><textarea rows={2} className="cf-input h-auto py-2" value={notes} onChange={(e) => setNotes(e.target.value)} data-testid="rx-notes" /></Field>
      <button disabled={busy} className="cf-btn-primary" data-testid="rx-save">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Save prescription</button>
    </form>
  );
}

export default function PatientDetail({ pid, role }) {
  const p = useApi(`/patients/${pid}`);
  const rec = useApi(`/patients/${pid}/records`);
  if (p.loading) return <Loading />;
  if (p.error) return <ErrorBox message={p.error} />;
  const patient = p.data;
  return (
    <div className="space-y-5" data-testid="patient-detail">
      <Card title="Patient information">
        <div className="flex items-center gap-4 mb-4">
          <Avatar name={patient.name} size="w-14 h-14" />
          <div>
            <p className="font-extrabold text-lg" data-testid="patient-name">{patient.name}</p>
            <p className="text-sm text-slate-500">{patient.phone} · {patient.email || "No email"}</p>
            <p className="text-xs text-slate-400">{patient.gender || "—"} · {fmtDate(patient.dob)} · {patient.blood_group || "—"}</p>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <div><span className="font-bold">Address:</span> {patient.address || "—"}</div>
          <div><span className="font-bold">Allergies:</span> {patient.allergies || "—"}</div>
          <div><span className="font-bold">Medical history:</span> {patient.medical_history || "—"}</div>
          <div><span className="font-bold">Source:</span> {patient.source}</div>
        </div>
        {patient.emergency_contact?.name ? (
          <div className="mt-3 text-sm"><span className="font-bold">Emergency contact:</span> {patient.emergency_contact.name} ({patient.emergency_contact.relation}) · {patient.emergency_contact.phone}</div>
        ) : null}
      </Card>
      {rec.data ? (
        <>
          <Card title={`Prescriptions (${rec.data.prescriptions?.length || 0})`}>
            {rec.data.prescriptions?.length ? <div className="space-y-3">{rec.data.prescriptions.map((x) => <RxCard key={x.id} rx={x} />)}</div> : <Empty title="No prescriptions" />}
          </Card>
          <Card title={`Reports (${rec.data.reports?.length || 0})`}>
            {rec.data.reports?.length ? <div className="space-y-2">{rec.data.reports.map((x) => <ReportRow key={x.id} r={x} />)}</div> : <Empty title="No reports" />}
          </Card>
          <Card title={`Consultation notes (${rec.data.notes?.length || 0})`}>
            {rec.data.notes?.length ? <div className="space-y-3">{rec.data.notes.map((x) => <NoteCard key={x.id} n={x} />)}</div> : <Empty title="No shared notes" />}
          </Card>
          <Card title={`Appointments (${rec.data.appointments?.length || 0})`}>
            {rec.data.appointments?.length ? (
              <div className="divide-y">
                {rec.data.appointments.map((a) => (
                  <div key={a.id} className="py-2.5 flex flex-wrap gap-3 text-sm">
                    <span className="font-mono text-xs font-bold">{a.code}</span>
                    <span>{fmtDate(a.date)}</span>
                    <span className="text-slate-500">{a.doctor_name}</span>
                    <Badge value={a.status} />
                  </div>
                ))}
              </div>
            ) : <Empty title="No appointments" />}
          </Card>
        </>
      ) : rec.loading ? <Loading /> : rec.error ? <ErrorBox message={rec.error} /> : null}
    </div>
  );
}