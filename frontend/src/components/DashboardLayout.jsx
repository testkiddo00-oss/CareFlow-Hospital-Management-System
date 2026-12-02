import { useState } from "react";
import { Outlet, Link, useNavigate, useLocation } from "react-router-dom";
import { Menu, X, LogOut, Bell, Siren, ChevronRight, User, Settings } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth, ROLE_HOME } from "@/context/AuthContext";
import { NotificationBell, useNotifications } from "@/components/NotificationBell";
import { Avatar } from "@/components/Common";

const NAV = {
  admin: [
    ["Overview", "/admin", "admin-overview"],
    ["Appointments", "/admin/appointments", "admin-appointments"],
    ["Doctors", "/admin/doctors", "admin-doctors"],
    ["Patients", "/admin/patients", "admin-patients"],
    ["Staff", "/admin/staff", "admin-staff"],
    ["Departments", "/admin/departments", "admin-departments"],
    ["Emergencies", "/admin/emergencies", "admin-emergencies"],
    ["Analytics", "/admin/analytics", "admin-analytics"],
    ["Settings", "/admin/settings", "admin-settings"],
    ["Notifications", "/admin/notifications", "admin-notifications"],
    ["Account", "/admin/account", "admin-account"],
  ],
  doctor: [
    ["Overview", "/doctor", "doctor-overview"],
    ["Appointments", "/doctor/appointments", "doctor-appointments"],
    ["Schedule", "/doctor/schedule", "doctor-schedule"],
    ["Patients", "/doctor/patients", "doctor-patients"],
    ["Prescriptions", "/doctor/prescriptions", "doctor-prescriptions"],
    ["Emergencies", "/doctor/emergencies", "doctor-emergencies"],
    ["Profile", "/doctor/profile", "doctor-profile"],
    ["Notifications", "/doctor/notifications", "doctor-notifications"],
    ["Account", "/doctor/account", "doctor-account"],
  ],
  patient: [
    ["Overview", "/patient", "patient-overview"],
    ["Book", "/patient/book", "patient-book"],
    ["Appointments", "/patient/appointments", "patient-appointments"],
    ["Records", "/patient/records", "patient-records"],
    ["Profile", "/patient/profile", "patient-profile"],
    ["Emergency", "/patient/emergency", "patient-emergency"],
    ["Notifications", "/patient/notifications", "patient-notifications"],
    ["Account", "/patient/account", "patient-account"],
  ],
  receptionist: [
    ["Overview", "/reception", "reception-overview"],
    ["Walk-in", "/reception/walk-in", "reception-walkin"],
    ["Queue", "/reception/queue", "reception-queue"],
    ["Appointments", "/reception/appointments", "reception-appointments"],
    ["Patients", "/reception/patients", "reception-patients"],
    ["Emergencies", "/reception/emergencies", "reception-emergencies"],
    ["Notifications", "/reception/notifications", "reception-notifications"],
    ["Account", "/reception/account", "reception-account"],
  ],
};

export default function DashboardLayout({ role }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const notif = useNotifications(false);
  const items = NAV[role] || [];

  const emergencyPath = role === "patient" ? "/patient/emergency" : `/${role}/emergencies`;

  const doLogout = async () => {
    await logout();
    nav("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0f1f3d] text-white transform transition-transform duration-200 md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="h-16 flex items-center px-5 border-b border-white/10">
          <Link to={ROLE_HOME[role] || "/"} className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-wecare-600 flex items-center justify-center font-bold">C</span>
            <span className="font-extrabold text-lg">CareFlow</span>
          </Link>
          <button className="ml-auto md:hidden" onClick={() => setOpen(false)}><X className="w-5 h-5" /></button>
        </div>
        <nav className="p-3 space-y-1 overflow-y-auto h-[calc(100vh-4rem)]">
          {items.map(([label, path]) => {
            const active = loc.pathname === path;
            return (
              <Link key={path} to={path} onClick={() => setOpen(false)} className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-semibold transition ${active ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"}`} data-testid={`nav-${label.toLowerCase().replace(/\s+/g, "-")}`}>
                <ChevronRight className="w-4 h-4" /> {label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {open && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} />}

      {/* Main */}
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen">
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 h-16 flex items-center px-4 gap-3">
          <button className="md:hidden" onClick={() => setOpen(true)} data-testid="mobile-menu-btn"><Menu className="w-5 h-5" /></button>
          <div className="flex-1" />
          <Link to={emergencyPath} className="cf-btn-danger cf-btn-sm" data-testid="emergency-btn"><Siren className="w-4 h-4" /> Emergency</Link>
          <NotificationBell base={`/${role}`} />
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2 rounded-full px-2 py-1 hover:bg-slate-100" data-testid="profile-menu-trigger">
              <Avatar src={user?.photo_url} name={user?.name} size="w-8 h-8" />
              <span className="hidden sm:block text-sm font-bold text-slate-700">{user?.name}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><Link to={`/${role}/account`} className="flex items-center gap-2"><User className="w-4 h-4" /> Account</Link></DropdownMenuItem>
              {role === "doctor" && <DropdownMenuItem asChild><Link to="/doctor/profile" className="flex items-center gap-2"><Settings className="w-4 h-4" /> Profile</Link></DropdownMenuItem>}
              {role === "patient" && <DropdownMenuItem asChild><Link to="/patient/profile" className="flex items-center gap-2"><Settings className="w-4 h-4" /> Profile</Link></DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={doLogout} className="flex items-center gap-2 text-rose-600"><LogOut className="w-4 h-4" /> Logout</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}