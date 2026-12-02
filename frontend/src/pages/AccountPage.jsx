import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { PageHeader, Card, Field } from "@/components/Common";
import { useAuth } from "@/context/AuthContext";

export default function AccountPage() {
  const { user, setUser } = useAuth();
  const [f, setF] = useState({ current_password: "", new_password: "", confirm: "" });
  const [photo, setPhoto] = useState(user?.photo_url || "");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (f.new_password !== f.confirm) return toast.error("New passwords do not match");
    setBusy(true);
    try {
      await api.post("/auth/change-password", { current_password: f.current_password, new_password: f.new_password });
      toast.success("Password changed");
      setF({ current_password: "", new_password: "", confirm: "" });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  const savePhoto = async (e) => {
    e.preventDefault();
    setPhotoBusy(true);
    try {
      const r = await api.put("/auth/me", { photo_url: photo });
      setUser?.(r.data);
      toast.success("Profile picture updated");
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Account" subtitle={`${user.email} · ${user.role}`} />
      <Card title="Profile picture" className="max-w-lg">
        <form onSubmit={savePhoto} className="space-y-3">
          <div className="flex items-center gap-3">
            {photo ? <img src={photo} alt="profile" className="w-16 h-16 rounded-full object-cover bg-slate-100" /> : <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">RF</div>}
            <div className="flex-1">
              <Field label="Photo URL"><input className="cf-input" value={photo} onChange={(e) => setPhoto(e.target.value)} data-testid="account-photo-url" placeholder="https://..." /></Field>
            </div>
          </div>
          <button disabled={photoBusy} className="cf-btn-primary" data-testid="account-photo-save">{photoBusy && <Loader2 className="w-4 h-4 animate-spin" />} Save picture</button>
        </form>
      </Card>
      <Card title="Change password" className="max-w-lg">
        <form onSubmit={submit} className="space-y-3">
          <Field label="Current password"><input type="password" required className="cf-input" value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} data-testid="account-current-password" /></Field>
          <Field label="New password (min 8 characters)"><input type="password" required minLength={8} className="cf-input" value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} data-testid="account-new-password" /></Field>
          <Field label="Confirm new password"><input type="password" required minLength={8} className="cf-input" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} data-testid="account-confirm-password" /></Field>
          <button disabled={busy} className="cf-btn-primary" data-testid="account-save-btn">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Update password</button>
        </form>
      </Card>
    </div>
  );
}
