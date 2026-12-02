import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api, fmtDateTime } from "@/lib/api";
import { Empty, Loading, PageHeader, Card } from "@/components/Common";

const target = (base, link) => {
  if (!link) return null;
  if (link.startsWith(base)) return link;
  if (link === "/emergencies") return base === "/patient" ? "/patient/emergency" : `${base}/emergencies`;
  return null;
};

export function useNotifications(poll = true) {
  const [data, setData] = useState({ items: [], unread: 0 });
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try {
      const r = await api.get("/notifications");
      setData(r.data);
    } catch { /* surfaced on page */ }
    setLoading(false);
  }, []);
  useEffect(() => {
    load();
    if (!poll) { return undefined; }
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load, poll]);
  const markRead = async (id) => { await api.post(`/notifications/${id}/read`); load(); };
  const markAll = async () => { await api.post("/notifications/read-all"); load(); };
  return { ...data, loading, load, markRead, markAll };
}

const Item = ({ n, onClick }) => (
  <button onClick={onClick} className={`w-full text-left flex gap-3 px-4 py-3 hover:bg-slate-50 ${n.read ? "" : "bg-wecare-50/50"}`} data-testid={`notification-${n.id}`}>
    <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${n.read ? "bg-slate-200" : n.type === "emergency" ? "bg-rose-500" : "bg-wecare-600"}`} />
    <span className="flex-1 min-w-0">
      <span className="block text-sm font-bold text-slate-800">{n.title}</span>
      <span className="block text-xs text-slate-500">{n.message}</span>
      <span className="block text-[10px] text-slate-400 mt-0.5">{fmtDateTime(n.created_at)}</span>
    </span>
  </button>
);

export const NotificationBell = ({ base }) => {
  const n = useNotifications();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const click = async (x) => {
    if (!x.read) await n.markRead(x.id);
    const t = target(base, x.link);
    setOpen(false);
    if (t) nav(t);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className="relative w-10 h-10 rounded-full flex items-center justify-center hover:bg-slate-100" data-testid="notification-bell">
        <Bell className="w-5 h-5 text-slate-600" />
        {n.unread > 0 && <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center" data-testid="notification-unread-count">{n.unread}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 sm:w-96 p-0 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <span className="font-bold text-sm">Notification Center</span>
          <button className="text-xs font-semibold text-wecare-600 flex items-center gap-1" onClick={n.markAll} data-testid="notification-mark-all-btn"><CheckCheck className="w-3.5 h-3.5" /> Mark all read</button>
        </div>
        <div className="max-h-96 overflow-y-auto divide-y">
          {n.items.length ? n.items.slice(0, 8).map((x) => <Item key={x.id} n={x} onClick={() => click(x)} />) : <Empty title="You're all caught up" />}
        </div>
        <button className="w-full py-2.5 text-xs font-bold text-wecare-700 border-t hover:bg-slate-50" onClick={() => { setOpen(false); nav(`${base}/notifications`); }} data-testid="notification-view-all-btn">View all notifications</button>
      </PopoverContent>
    </Popover>
  );
};

export default function NotificationsPage({ base }) {
  const n = useNotifications(false);
  const nav = useNavigate();
  return (
    <div>
      <PageHeader title="Notifications" subtitle="In-app alerts for your account. CareFlow does not send SMS or WhatsApp messages." actions={<button className="cf-btn-outline" onClick={n.markAll} data-testid="notifications-mark-all-btn"><CheckCheck className="w-4 h-4" /> Mark all read</button>} />
      <Card>
        {n.loading ? <Loading /> : n.items.length ? (
          <div className="divide-y -mx-5">{n.items.map((x) => <Item key={x.id} n={x} onClick={async () => { if (!x.read) await n.markRead(x.id); const t = target(base, x.link); if (t) nav(t); }} />)}</div>
        ) : <Empty title="No notifications yet" />}
      </Card>
    </div>
  );
}
