import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/AuthContext";
import Home from "@/pages/Home";
import { Login, Register, ForgotPassword, ResetPassword } from "@/pages/AuthPages";
import DashboardLayout from "@/components/DashboardLayout";
import NotificationsPage from "@/components/NotificationBell";
import AccountPage from "@/pages/AccountPage";
import AppointmentsTable from "@/components/AppointmentsTable";
import EmergencyBoard from "@/components/EmergencyBoard";
import { PageHeader } from "@/components/Common";
import { AdminOverview, AdminDoctors, AdminPatients, AdminPatientView, AdminStaff, AdminDepartments, AdminAnalytics, AdminSettings } from "@/pages/AdminPages";
import { DoctorOverview, DoctorAppointments, DoctorSchedule, DoctorPatients, DoctorPatientView, DoctorPrescriptions, DoctorProfile } from "@/pages/DoctorPages";
import { PatientOverview, PatientBook, PatientAppointments, PatientRecords, PatientProfile, PatientEmergency } from "@/pages/PatientPages";
import { ReceptionOverview, ReceptionWalkIn, ReceptionQueue, ReceptionAppointments, ReceptionPatients } from "@/pages/ReceptionPages";

const AdminAppointments = () => <div><PageHeader title="All appointments" subtitle="Filter by date, doctor, department or status." /><AppointmentsTable role="admin" /></div>;
const common = (base) => [
  <Route key="n" path="notifications" element={<NotificationsPage base={base} />} />,
  <Route key="a" path="account" element={<AccountPage />} />,
];

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/admin" element={<DashboardLayout role="admin" />}>
            <Route index element={<AdminOverview />} />
            <Route path="appointments" element={<AdminAppointments />} />
            <Route path="doctors" element={<AdminDoctors />} />
            <Route path="patients" element={<AdminPatients />} />
            <Route path="patients/:pid" element={<AdminPatientView />} />
            <Route path="staff" element={<AdminStaff />} />
            <Route path="departments" element={<AdminDepartments />} />
            <Route path="emergencies" element={<EmergencyBoard role="admin" />} />
            <Route path="analytics" element={<AdminAnalytics />} />
            <Route path="settings" element={<AdminSettings />} />
            {common("/admin")}
          </Route>
          <Route path="/doctor" element={<DashboardLayout role="doctor" />}>
            <Route index element={<DoctorOverview />} />
            <Route path="appointments" element={<DoctorAppointments />} />
            <Route path="schedule" element={<DoctorSchedule />} />
            <Route path="patients" element={<DoctorPatients />} />
            <Route path="patients/:pid" element={<DoctorPatientView />} />
            <Route path="prescriptions" element={<DoctorPrescriptions />} />
            <Route path="emergencies" element={<EmergencyBoard role="doctor" />} />
            <Route path="profile" element={<DoctorProfile />} />
            {common("/doctor")}
          </Route>
          <Route path="/patient" element={<DashboardLayout role="patient" />}>
            <Route index element={<PatientOverview />} />
            <Route path="book" element={<PatientBook />} />
            <Route path="appointments" element={<PatientAppointments />} />
            <Route path="records" element={<PatientRecords />} />
            <Route path="profile" element={<PatientProfile />} />
            <Route path="emergency" element={<PatientEmergency />} />
            {common("/patient")}
          </Route>
          <Route path="/reception" element={<DashboardLayout role="receptionist" />}>
            <Route index element={<ReceptionOverview />} />
            <Route path="walk-in" element={<ReceptionWalkIn />} />
            <Route path="queue" element={<ReceptionQueue />} />
            <Route path="appointments" element={<ReceptionAppointments />} />
            <Route path="patients" element={<ReceptionPatients />} />
            <Route path="emergencies" element={<EmergencyBoard role="receptionist" />} />
            {common("/reception")}
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster position="top-right" richColors closeButton />
    </AuthProvider>
  );
}
