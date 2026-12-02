import { useState } from "react";
import { Siren, PhoneCall, CheckCircle2, Loader2, Info } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { Modal, Field } from "@/components/Common";
import { useAuth } from "@/context/AuthContext";

const PRI = ["critical", "high", "moderate", "low"];

export const SosDialog = ({ open, onClose, phone = "7304091426", sos = true }) => {
  const { user } = useAuth();
  const [step, setStep] = useState(sos ? "confirm" : "form");
  const self = user?.role === "patient";
  const [form, setForm] = useState({ name: self ? user.name : "", phone: self ? user.phone || "" : "", description: sos ? "SOS — immediate help needed" : "", priority: sos ? "critical" : "high", location: "", emergency_contact_name: "", emergency_contact_phone: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const close = () => { setStep(sos ? "confirm" : "form"); setDone(null); onClose(); };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const url = user ? "/emergencies" : "/public/emergency";
      const r = await api.post(url, { ...form, sos });
      setDone(r.data);
      toast.success("Emergency request recorded");
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={close} title={sos ? "SOS Emergency Signal" : "Request Emergency Assistance"} testid="sos-dialog">
      <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex gap-2">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>For life-threatening emergencies, call the hospital ER line or your local emergency number (112) immediately. This form alerts CareFlow hospital staff inside the system only — it does <b>not</b> dispatch an ambulance.</span>
      </div>
      <a href={`tel:${phone}`} className="cf-btn-danger w-full" data-testid="sos-call-btn"><PhoneCall className="w-4 h-4" /> Call ER {phone}</a>
      {done ? (
        <div className="text-center py-4" data-testid="sos-success">
          <CheckCircle2 className="w-10 h-10 text-teal-600 mx-auto" />
          <p className="font-bold mt-2">Request {done.code} recorded</p>
          <p className="text-xs text-slate-500 mt-1">Hospital front-desk and admin staff have been alerted in CareFlow. Keep your phone reachable.</p>
          <button className="cf-btn-outline mt-4" onClick={close} data-testid="sos-close-btn">Close</button>
        </div>
      ) : step === "confirm" ? (
        <div className="text-center py-2">
          <div className="w-14 h-14 mx-auto rounded-full bg-rose-100 text-rose-600 flex items-center justify-center animate-pulse"><Siren className="w-7 h-7" /></div>
          <p className="text-sm text-slate-600 mt-3">Are you sure you want to send an SOS alert to hospital staff?</p>
          <div className="grid grid-cols-2 gap-2 mt-4">
            <button className="cf-btn-ghost border border-slate-200" onClick={close} data-testid="sos-cancel-btn">Cancel</button>
            <button className="cf-btn-danger" onClick={() => setStep("form")} data-testid="sos-confirm-btn">Yes, continue</button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="sos-form">
          <Field label="Patient name *"><input required minLength={2} className="cf-input" value={form.name} onChange={set("name")} data-testid="sos-name-input" /></Field>
          <Field label="Contact phone *"><input required minLength={6} className="cf-input" value={form.phone} onChange={set("phone")} data-testid="sos-phone-input" /></Field>
          <Field label="What is happening? *" className="sm:col-span-2"><textarea required minLength={3} rows={2} className="cf-input h-auto py-2" value={form.description} onChange={set("description")} data-testid="sos-description-input" /></Field>
          <Field label="Priority">
            <select className="cf-input" value={form.priority} onChange={set("priority")} data-testid="sos-priority-select">{PRI.map((p) => <option key={p} value={p}>{p}</option>)}</select>
          </Field>
          <Field label="Location"><input className="cf-input" value={form.location} onChange={set("location")} data-testid="sos-location-input" /></Field>
          <Field label="Emergency contact name"><input className="cf-input" value={form.emergency_contact_name} onChange={set("emergency_contact_name")} data-testid="sos-ec-name-input" /></Field>
          <Field label="Emergency contact phone"><input className="cf-input" value={form.emergency_contact_phone} onChange={set("emergency_contact_phone")} data-testid="sos-ec-phone-input" /></Field>
          <button disabled={busy} className="cf-btn-danger sm:col-span-2" data-testid="sos-submit-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Siren className="w-4 h-4" />} Send alert to hospital staff</button>
        </form>
      )}
    </Modal>
  );
};
