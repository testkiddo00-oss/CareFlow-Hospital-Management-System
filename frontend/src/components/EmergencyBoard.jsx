import { useState } from "react";
import { toast } from "sonner";
import { api, errMsg, useApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { PageHeader, Card, Loading, Empty, ErrorBox, Badge, Field, Modal, Table } from "@/components/Common";
import { SosDialog } from "@/components/SosDialog";

export default function EmergencyBoard({ role }) {
  const { user } = useAuth();
  const isPatient = role === "patient";
  const list = useApi(isPatient ? "/emergencies/mine" : "/emergencies");
  const [patching, setPatching] = useState(null);
  const [form, setForm] = useState({ status: "", priority: "", note: "" });
  const [sosOpen, setSosOpen] = useState(false);

  const savePatch = async (id) => {
    try {
      const body = {};
      if (form.status) body.status = form.status;
      if (form.priority) body.priority = form.priority;
      if (form.note) body.note = form.note;
      await api.patch(`/emergencies/${id}`, body);
      toast.success("Emergency case updated");
      setPatching(null);
      list.reload();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const registerPatient = async (id) => {
    try {
      const r = await api.post(`/emergencies/${id}/register-patient`);
      toast.success(r.data?.existing ? "Patient already registered" : "Patient registered");
      list.reload();
    } catch (e) { toast.error(errMsg(e)); }
  };

  if (list.loading) return <Loading />;
  if (list.error) return <ErrorBox message={list.error} onRetry={list.reload} />;

  const cases = list.data || [];

  return (
    <div>
      <PageHeader title="Emergency cases" subtitle="Internal in-app emergency management only. No ambulance dispatch integration." actions={
        isPatient ? <button className="cf-btn-danger" onClick={() => setSosOpen(true)} data-testid="emergency-sos-btn">SOS alert</button> : null
      } />
      {isPatient && sosOpen && <SosDialog open sos phone="7304091426" onClose={() => { setSosOpen(false); list.reload(); }} />}
      {cases.length === 0 ? <Empty title="No emergency cases" /> : (
        <Card>
          <div className="space-y-3">
            {cases.map((c) => (
              <div key={c.id} className="cf-card p-4 space-y-2" data-testid={`emergency-case-${c.code}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold">{c.code}</span>
                  <Badge value={c.priority} />
                  <Badge value={c.status} />
                  <span className="font-bold text-sm">{c.name}</span>
                  <span className="text-xs text-slate-500">{c.phone}</span>
                </div>
                <p className="text-sm text-slate-700">{c.description}</p>
                <p className="text-xs text-slate-500">{c.location} · {c.department_name || "No dept"} · {c.doctor_name || "Unassigned"}</p>
                {!isPatient && (
                  <div className="flex flex-wrap gap-2">
                    <button className="cf-btn-outline cf-btn-sm" onClick={() => { setPatching(c.id); setForm({ status: c.status, priority: c.priority, note: "" }); }} data-testid={`emergency-edit-${c.code}`}>Update</button>
                    {(role === "admin" || role === "receptionist") && !c.patient_id && (
                      <button className="cf-btn-ghost cf-btn-sm" onClick={() => registerPatient(c.id)} data-testid={`emergency-register-${c.code}`}>Register patient</button>
                    )}
                  </div>
                )}
                {patching === c.id && (
                  <div className="grid sm:grid-cols-3 gap-2 pt-2">
                    <select className="cf-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} data-testid="emergency-status-select">
                      <option value="">Status</option>
                      <option value="acknowledged">Acknowledged</option>
                      <option value="in_progress">In progress</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                    {(role === "admin" || role === "receptionist") && (
                      <select className="cf-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} data-testid="emergency-priority-select">
                        <option value="">Priority</option>
                        <option value="critical">Critical</option>
                        <option value="high">High</option>
                        <option value="moderate">Moderate</option>
                        <option value="low">Low</option>
                      </select>
                    )}
                    <input className="cf-input" placeholder="Note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} data-testid="emergency-note-input" />
                    <div className="sm:col-span-3 flex gap-2">
                      <button className="cf-btn-primary cf-btn-sm" onClick={() => savePatch(c.id)} data-testid="emergency-save-btn">Save</button>
                      <button className="cf-btn-ghost cf-btn-sm" onClick={() => setPatching(null)}>Cancel</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}