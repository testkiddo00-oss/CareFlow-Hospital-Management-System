import { useEffect, useState } from "react";
import { Plus, Trash2, Loader2, CalendarOff, Save } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, useApi, DAYS, todayISO, fmtDate } from "@/lib/api";
import { Card, Field, Loading, ErrorBox, Empty } from "@/components/Common";

export default function ScheduleEditor({ doctorId }) {
  const res = useApi(`/schedules/${doctorId}`);
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ex, setEx] = useState({ date: todayISO(), type: "holiday", start_time: "", end_time: "", reason: "" });
  useEffect(() => {
    if (res.data) { setS({ working_days: [], start_time: "09:00", end_time: "17:00", slot_minutes: 30, breaks: [], ...res.data.schedule }); }
  }, [res.data]);
  if (res.loading && !s) return <Loading />;
  if (res.error) return <ErrorBox message={res.error} onRetry={res.reload} />;
  if (!s) return null;

  const toggleDay = (i) => setS({ ...s, working_days: s.working_days.includes(i) ? s.working_days.filter((d) => d !== i) : [...s.working_days, i].sort() });
  const setBreak = (i, k) => (e) => setS({ ...s, breaks: s.breaks.map((b, j) => (j === i ? { ...b, [k]: e.target.value } : b)) });
  const save = async () => {
    setBusy(true);
    try {
      await api.put(`/schedules/${doctorId}`, { working_days: s.working_days, start_time: s.start_time, end_time: s.end_time, slot_minutes: Number(s.slot_minutes), breaks: s.breaks });
      toast.success("Schedule saved — booking slots updated");
      res.reload();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const addEx = async (e) => {
    e.preventDefault();
    try {
      const body = { ...ex, start_time: ex.type === "block" ? ex.start_time : null, end_time: ex.type === "block" ? ex.end_time : null };
      const r = await api.post(`/schedules/${doctorId}/exceptions`, body);
      toast.success(r.data.affected_appointments ? `Saved. ${r.data.affected_appointments} existing appointment(s) on that day need rescheduling.` : "Saved");
      res.reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  const delEx = async (id) => {
    try {
      await api.delete(`/schedules/${doctorId}/exceptions/${id}`);
      res.reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
      <Card title="Weekly working hours" className="xl:col-span-3" testid="schedule-weekly-card">
        <p className="cf-label">Working days</p>
        <div className="flex flex-wrap gap-2 mb-4">
          {DAYS.map((d, i) => (
            <button key={d} type="button" onClick={() => toggleDay(i)} data-testid={`schedule-day-${d.toLowerCase()}`}
              className={`w-14 h-10 rounded-xl text-sm font-bold border ${s.working_days.includes(i) ? "bg-wecare-600 text-white border-wecare-600" : "bg-white text-slate-500 border-slate-200"}`}>{d}</button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Start time"><input type="time" className="cf-input" value={s.start_time} onChange={(e) => setS({ ...s, start_time: e.target.value })} data-testid="schedule-start-time" /></Field>
          <Field label="End time"><input type="time" className="cf-input" value={s.end_time} onChange={(e) => setS({ ...s, end_time: e.target.value })} data-testid="schedule-end-time" /></Field>
          <Field label="Consultation (min)"><select className="cf-input" value={s.slot_minutes} onChange={(e) => setS({ ...s, slot_minutes: e.target.value })} data-testid="schedule-slot-minutes">{[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m}</option>)}</select></Field>
        </div>
        <p className="cf-label mt-4">Breaks</p>
        <div className="space-y-2">
          {s.breaks.map((b, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="time" className="cf-input w-36" value={b.start} onChange={setBreak(i, "start")} data-testid={`schedule-break-start-${i}`} /><span className="text-slate-400">to</span>
              <input type="time" className="cf-input w-36" value={b.end} onChange={setBreak(i, "end")} data-testid={`schedule-break-end-${i}`} />
              <button className="cf-btn-ghost px-2" onClick={() => setS({ ...s, breaks: s.breaks.filter((_, j) => j !== i) })} data-testid={`schedule-break-remove-${i}`}><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <button className="cf-btn-ghost cf-btn-sm border border-slate-200" onClick={() => setS({ ...s, breaks: [...s.breaks, { start: "13:00", end: "14:00" }] })} data-testid="schedule-add-break-btn"><Plus className="w-3.5 h-3.5" /> Add break</button>
        </div>
        <button disabled={busy} onClick={save} className="cf-btn-primary mt-5" data-testid="schedule-save-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save schedule</button>
      </Card>
      <Card title="Holidays & blocked time" className="xl:col-span-2" testid="schedule-exceptions-card">
        <form onSubmit={addEx} className="grid grid-cols-2 gap-2 mb-4">
          <Field label="Date"><input type="date" min={todayISO()} required className="cf-input" value={ex.date} onChange={(e) => setEx({ ...ex, date: e.target.value })} data-testid="exception-date" /></Field>
          <Field label="Type"><select className="cf-input" value={ex.type} onChange={(e) => setEx({ ...ex, type: e.target.value })} data-testid="exception-type"><option value="holiday">Full-day holiday</option><option value="block">Block time</option></select></Field>
          {ex.type === "block" && <><Field label="From"><input type="time" required className="cf-input" value={ex.start_time} onChange={(e) => setEx({ ...ex, start_time: e.target.value })} data-testid="exception-start" /></Field>
            <Field label="To"><input type="time" required className="cf-input" value={ex.end_time} onChange={(e) => setEx({ ...ex, end_time: e.target.value })} data-testid="exception-end" /></Field></>}
          <Field label="Reason" className="col-span-2"><input className="cf-input" value={ex.reason} onChange={(e) => setEx({ ...ex, reason: e.target.value })} data-testid="exception-reason" /></Field>
          <button className="cf-btn-outline cf-btn-sm col-span-2" data-testid="exception-add-btn"><CalendarOff className="w-3.5 h-3.5" /> Add exception</button>
        </form>
        {res.data.exceptions.length ? (
          <ul className="divide-y">{res.data.exceptions.map((e) => (
            <li key={e.id} className="py-2 flex items-center gap-2 text-sm" data-testid={`exception-${e.id}`}>
              <span className="font-semibold">{fmtDate(e.date)}</span><span className="text-xs text-slate-500 flex-1">{e.type === "holiday" ? "Holiday" : `${e.start_time}–${e.end_time}`} {e.reason && `· ${e.reason}`}</span>
              <button className="cf-btn-ghost px-2" onClick={() => delEx(e.id)} data-testid={`exception-remove-${e.id}`}><Trash2 className="w-4 h-4" /></button>
            </li>
          ))}</ul>
        ) : <Empty title="No exceptions" text="Add holidays or block slots you can't take." />}
      </Card>
    </div>
  );
}
