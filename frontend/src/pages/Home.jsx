import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, ArrowRight, PhoneCall, Siren, HeartPulse, Stethoscope, CalendarCheck, ShieldPlus, MapPin, Mail, Clock, Building2, Users, Award, Baby, Brain, Bone, Activity, Menu, X } from "lucide-react";
import { useApi } from "@/lib/api";
import { useAuth, ROLE_HOME } from "@/context/AuthContext";
import { Logo } from "@/components/Common";
import { ThreeBg } from "@/components/ThreeBg";
import { SosDialog } from "@/components/SosDialog";

const LINKS = [["about", "About Us"], ["services", "Services"], ["specialists", "Specialists"], ["how-it-works", "How It Works"], ["book", "Book"], ["contact", "Contact"]];
const DEPT_ICON = { Cardiology: HeartPulse, Neurology: Brain, Pediatrics: Baby, Orthopedics: Bone, "General Medicine": Stethoscope, Emergency: Siren };
const Img = ({ src, alt, className }) => <img src={src} alt={alt} className={className} onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />;

const Nav = ({ onSos }) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-100 h-16 flex items-center">
      <div className="max-w-7xl mx-auto px-6 w-full flex items-center justify-between">
        <a href="#top" data-testid="nav-logo"><Logo /></a>
        <nav className="hidden lg:flex items-center gap-6 text-xs font-semibold text-slate-600">
          {LINKS.map(([id, l]) => <a key={id} href={`#${id}`} className="hover:text-wecare-600 transition-colors" data-testid={`home-nav-${id}`}>{l}</a>)}
          <a href="#emergency" className="flex items-center gap-1.5 text-rose-600 font-bold" data-testid="home-nav-emergency"><span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" /> Emergency</a>
        </nav>
        <div className="flex items-center gap-2.5">
          <Link to="/login" className="cf-btn-outline cf-btn-sm" data-testid="nav-login-btn">Login</Link>
          <Link to="/register" className="cf-btn-primary cf-btn-sm" data-testid="nav-register-btn">Register</Link>
          <button className="lg:hidden cf-btn-ghost px-2" onClick={() => setOpen(!open)} data-testid="home-mobile-menu-btn">{open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}</button>
        </div>
      </div>
      {open && (
        <div className="lg:hidden absolute top-16 inset-x-0 bg-white border-b shadow-lg p-4 grid gap-2 text-sm font-semibold">
          {LINKS.map(([id, l]) => <a key={id} href={`#${id}`} onClick={() => setOpen(false)} className="py-1.5">{l}</a>)}
          <button onClick={() => { setOpen(false); onSos(); }} className="text-left py-1.5 text-rose-600">Emergency SOS</button>
        </div>
      )}
    </header>
  );
};

const Hero = ({ phone, onBook }) => (
  <section id="top" className="relative min-h-[calc(100vh-4rem)] lg:h-[calc(100vh-4rem)] lg:max-h-[720px] flex items-center overflow-hidden bg-gradient-to-b from-[#edf4ff] via-[#f5f9ff] to-white border-b border-slate-100 py-10 lg:py-0">
    <ThreeBg />
    <div className="max-w-7xl mx-auto px-6 w-full relative z-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-5 space-y-5 fade-up">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-wecare-100/80 border border-wecare-200 text-wecare-700 text-[11px] font-extrabold uppercase tracking-wide"><ShieldCheck className="w-3.5 h-3.5" /> Next-Gen Hospital Platform</div>
          <h1 className="text-4xl sm:text-5xl lg:text-5xl font-extrabold text-slate-900 leading-[1.1] tracking-tight">Your Health, Our Commitment— <span className="text-wecare-600">Today and Always</span></h1>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed max-w-md font-medium">Book verified specialists in real time, manage records and prescriptions securely, and reach our emergency team 24/7 — all in one connected CareFlow system.</p>
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={onBook} className="cf-btn-primary" data-testid="hero-book-btn">Book An Appointment <ArrowRight className="w-4 h-4" /></button>
            <a href="#emergency" className="cf-btn-danger" data-testid="hero-emergency-btn"><Siren className="w-4 h-4" /> Emergency Assistance</a>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <div className="flex -space-x-2">{["p1", "p2", "p3", "p4"].map((p) => <Img key={p} src={`/img/${p}.jpg`} alt="Patient" className="h-8 w-8 rounded-full ring-2 ring-white object-cover bg-wecare-100" />)}</div>
            <div className="text-[11px] font-bold text-slate-700 leading-tight">Live slot availability<br /><span className="text-slate-400 font-semibold">Verified doctors only</span></div>
          </div>
        </div>
        <div className="lg:col-span-7 relative flex justify-center lg:justify-end">
          <div className="relative w-full max-w-lg lg:max-w-xl">
            <div className="rounded-3xl overflow-hidden shadow-2xl border border-white/60 bg-wecare-100">
              <Img src="/img/hero.jpg" alt="CareFlow doctors team" className="w-full h-[340px] sm:h-[430px] object-cover object-top" />
            </div>
            <div className="absolute -top-3 left-3 sm:-left-4 glass-badge p-2 pr-4 rounded-full flex items-center gap-2.5">
              <div className="flex -space-x-2"><Img src="/img/d1.jpg" alt="Doctor" className="h-7 w-7 rounded-full ring-2 ring-white object-cover" /><Img src="/img/d2.jpg" alt="Doctor" className="h-7 w-7 rounded-full ring-2 ring-white object-cover" /></div>
              <span className="text-xs font-extrabold text-slate-900">Verified Specialists</span>
            </div>
            <a href={`tel:${phone}`} className="absolute -bottom-3 right-3 sm:right-4 bg-white/95 backdrop-blur-md px-4 py-2.5 rounded-full shadow-xl border border-slate-100 flex items-center gap-2.5 hover:scale-105 transition-transform" data-testid="hero-hotline-link">
              <span className="w-8 h-8 rounded-full bg-wecare-600 text-white flex items-center justify-center"><PhoneCall className="w-3.5 h-3.5" /></span>
              <span><span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wide">24x7 Emergency Hotline</span><span className="block text-xs font-extrabold text-slate-900">{phone}</span></span>
            </a>
          </div>
        </div>
      </div>
    </div>
  </section>
);

const Emergency = ({ phone, onSos, onRequest }) => (
  <section id="emergency" className="py-14 bg-gradient-to-b from-rose-50/60 via-white to-wecare-50 border-b border-rose-100">
    <div className="max-w-7xl mx-auto px-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 border border-rose-200 text-rose-700 text-[10px] font-bold uppercase tracking-wider mb-2"><span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" /> Immediate Care</div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">24/7 Emergency Assistance</h2>
          <p className="text-slate-600 text-sm mt-1 max-w-xl">In a life-threatening emergency, call our ER line or your local emergency number (112) first. Do not wait for an online appointment.</p>
        </div>
        <button onClick={onSos} className="cf-btn-danger" data-testid="home-sos-btn"><Siren className="w-4 h-4" /> TRIGGER SOS ALERT</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-rose-100 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div><span className="w-9 h-9 rounded-xl bg-rose-500 text-white flex items-center justify-center mb-3"><PhoneCall className="w-4 h-4" /></span><h3 className="text-base font-bold">Direct ER Hotline</h3><p className="text-xs text-slate-500 mt-1 mb-4">Speak directly to the CareFlow emergency desk, any time of day.</p></div>
          <a href={`tel:${phone}`} className="cf-btn-danger w-full rounded-xl" data-testid="home-call-er-btn"><PhoneCall className="w-3.5 h-3.5" /> Call {phone}</a>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div><span className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center mb-3"><HeartPulse className="w-4 h-4" /></span><h3 className="text-base font-bold">Submit Emergency Request</h3><p className="text-xs text-slate-500 mt-1 mb-4">Share symptoms and contact details. Staff are alerted inside CareFlow instantly.</p></div>
          <button onClick={onRequest} className="cf-btn w-full rounded-xl bg-slate-900 text-white hover:bg-slate-800" data-testid="home-emergency-request-btn">Request Urgent Help</button>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div><span className="w-9 h-9 rounded-xl bg-wecare-600 text-white flex items-center justify-center mb-3"><Stethoscope className="w-4 h-4" /></span><h3 className="text-base font-bold">Pre-Register Your Visit</h3><p className="text-xs text-slate-500 mt-1 mb-4">Create a patient profile with emergency contacts so care starts faster.</p></div>
          <Link to="/register" className="cf-btn-outline w-full rounded-xl" data-testid="home-preregister-btn">Pre-Register Visit</Link>
        </div>
      </div>
    </div>
  </section>
);

const About = () => (
  <section id="about" className="py-16 bg-white">
    <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-2 gap-10 items-center">
      <div className="rounded-3xl overflow-hidden shadow-xl bg-wecare-100"><Img src="/img/d4.jpg" alt="CareFlow hospital team" className="w-full h-80 object-cover" /></div>
      <div>
        <span className="text-xs font-bold text-wecare-600 uppercase tracking-widest">About CareFlow</span>
        <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">One connected system for patients, doctors and hospital teams</h2>
        <p className="text-sm text-slate-600 mt-3 leading-relaxed">CareFlow digitizes the full hospital journey — online and walk-in appointments, doctor schedules, clinical notes, prescriptions, reports and emergency response — with role-based access so every person sees exactly what they should.</p>
        <div className="grid grid-cols-3 gap-3 mt-6">
          {[[Users, "4 roles", "One platform"], [Award, "Verified", "Doctors only"], [Clock, "24/7", "Emergency desk"]].map(([I, a, b]) => (
            <div key={a} className="cf-card p-4"><I className="w-5 h-5 text-wecare-600" /><p className="font-extrabold mt-2">{a}</p><p className="text-[11px] text-slate-500">{b}</p></div>
          ))}
        </div>
      </div>
    </div>
  </section>
);

const Services = ({ depts }) => (
  <section id="services">
    <div className="bg-wecare-600 py-10 text-white">
      <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        {[[Stethoscope, "Expert Medical Care", "Direct access to verified doctors across our specialties."], [CalendarCheck, "Instant Online Booking", "Live availability straight from each doctor's schedule."], [ShieldPlus, "Secure Digital Health", "Role-protected records, e-prescriptions and reports."]].map(([I, t, d]) => (
          <div key={t} className="flex items-start gap-3.5"><span className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0"><I className="w-5 h-5" /></span><div><h3 className="font-bold">{t}</h3><p className="text-wecare-100 text-xs mt-1">{d}</p></div></div>
        ))}
      </div>
    </div>
    <div className="max-w-7xl mx-auto px-6 py-14">
      <span className="text-xs font-bold text-wecare-600 uppercase tracking-widest">Healthcare Services</span>
      <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 mb-8">Departments & specialties</h2>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {(depts || []).map((d) => {
          const I = DEPT_ICON[d.name] || Building2;
          return (
            <div key={d.id} className="wecare-card p-4" data-testid={`home-dept-${d.id}`}>
              <span className="w-10 h-10 rounded-xl bg-wecare-50 text-wecare-600 flex items-center justify-center"><I className="w-5 h-5" /></span>
              <p className="font-bold text-sm mt-3">{d.name}</p><p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{d.description}</p>
            </div>
          );
        })}
      </div>
    </div>
  </section>
);

const Specialists = ({ doctors, onBook }) => (
  <section id="specialists" className="py-16 bg-white border-t border-slate-100">
    <div className="max-w-7xl mx-auto px-6">
      <div className="text-center max-w-2xl mx-auto mb-12"><span className="text-xs font-bold text-wecare-600 uppercase tracking-widest">Our Medical Team</span><h2 className="text-2xl sm:text-3xl font-extrabold mt-1">World-Class Specialists Dedicated To You</h2></div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {(doctors || []).slice(0, 8).map((d) => (
          <div key={d.id} className="wecare-card rounded-2xl overflow-hidden group" data-testid={`home-doctor-${d.id}`}>
            <div className="h-48 bg-wecare-50 overflow-hidden"><Img src={d.photo_url} alt={d.name} className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-300" /></div>
            <div className="p-4">
              <span className="text-[10px] font-bold text-wecare-600 uppercase">{d.department_name}</span>
              <h3 className="text-sm font-bold">{d.name}</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">{d.specialization} · {d.experience_years}+ years</p>
              <button onClick={onBook} className="cf-btn-outline cf-btn-sm w-full mt-3" data-testid={`home-doctor-book-${d.id}`}>Book visit</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  </section>
);

const How = () => (
  <section id="how-it-works" className="py-16 bg-slate-50 border-t border-slate-100">
    <div className="max-w-7xl mx-auto px-6">
      <div className="text-center max-w-2xl mx-auto mb-12"><span className="text-xs font-bold text-wecare-600 uppercase tracking-widest">Simple Step Guide</span><h2 className="text-2xl sm:text-3xl font-extrabold mt-1">How CareFlow Works For You</h2></div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[["01", "Create Account", "Register as a patient in under a minute."], ["02", "Choose Specialist", "Filter verified doctors by name, specialty or date."], ["03", "Pick a Live Slot", "Only genuinely free slots from the doctor's schedule are shown."], ["04", "Receive Quality Care", "Get confirmations, prescriptions and reports in your dashboard."]].map(([n, t, d]) => (
          <div key={n} className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm"><span className="w-9 h-9 rounded-full bg-wecare-100 text-wecare-600 font-extrabold flex items-center justify-center text-xs mb-3">{n}</span><h3 className="font-bold mb-1.5">{t}</h3><p className="text-slate-600 text-xs">{d}</p></div>
        ))}
      </div>
    </div>
  </section>
);

const BookCta = ({ onBook, depts }) => (
  <section id="book" className="py-16 bg-white">
    <div className="max-w-7xl mx-auto px-6">
      <div className="rounded-3xl bg-navy-900 text-white p-8 sm:p-12 grid lg:grid-cols-2 gap-8 items-center relative overflow-hidden">
        <div className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-wecare-600/30 blur-3xl" />
        <div className="relative">
          <span className="text-xs font-bold text-wecare-300 uppercase tracking-widest">Appointment Booking</span>
          <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">Book your visit with real-time availability</h2>
          <p className="text-sm text-slate-300 mt-3">Choose a department, see each doctor's open slots, and confirm in a few taps. Double bookings are impossible — every slot is locked at confirmation.</p>
          <button onClick={onBook} className="cf-btn bg-white text-navy-900 hover:bg-wecare-50 mt-6" data-testid="book-cta-btn">Start booking <ArrowRight className="w-4 h-4" /></button>
        </div>
        <div className="relative grid grid-cols-2 gap-3">
          {(depts || []).slice(0, 6).map((d) => (
            <button key={d.id} onClick={onBook} className="text-left rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-4 transition-colors" data-testid={`book-dept-${d.id}`}>
              <p className="font-bold text-sm">{d.name}</p><p className="text-[11px] text-slate-400">{d.doctor_count} doctor{d.doctor_count === 1 ? "" : "s"} available</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  </section>
);

const Contact = ({ s }) => (
  <section id="contact" className="py-16 bg-slate-50 border-t border-slate-100">
    <div className="max-w-7xl mx-auto px-6">
      <span className="text-xs font-bold text-wecare-600 uppercase tracking-widest">Contact</span>
      <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 mb-8">Reach {s.hospital_name}</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[[PhoneCall, "Phone", s.phone, `tel:${s.phone}`], [Siren, "Emergency", s.emergency_phone, `tel:${s.emergency_phone}`], [Mail, "Email", s.email], [Clock, "Hours", s.opening_hours], [MapPin, "Address", s.address]].map(([I, l, v, href]) => (
          <div key={l} className="cf-card p-5" data-testid={`contact-${l.toLowerCase()}`}>
            <I className="w-5 h-5 text-wecare-600" /><p className="text-xs font-semibold text-slate-500 mt-2">{l}</p>
            {href ? <a href={href} className="font-bold text-slate-900 hover:text-wecare-600">{v}</a> : <p className="font-bold text-slate-900 text-sm">{v}</p>}
          </div>
        ))}
      </div>
    </div>
  </section>
);

export default function Home() {
  const { user } = useAuth();
  const nav = useNavigate();
  const settings = useApi("/public/settings");
  const docs = useApi("/public/doctors");
  const depts = useApi("/public/departments");
  const [sos, setSos] = useState(null);
  const s = settings.data || { hospital_name: "CareFlow Hospital", phone: "7304091426", emergency_phone: "7304091426", email: "", opening_hours: "", address: "" };
  const onBook = () => nav(user ? (user.role === "patient" ? "/patient/book" : ROLE_HOME[user.role]) : "/login?next=/patient/book");
  return (
    <div className="bg-[#f8fafc]">
      <Nav onSos={() => setSos("sos")} />
      <Hero phone={s.emergency_phone} onBook={onBook} />
      <Emergency phone={s.emergency_phone} onSos={() => setSos("sos")} onRequest={() => setSos("form")} />
      <About />
      <Services depts={depts.data} />
      <Specialists doctors={docs.data} onBook={onBook} />
      <How />
      <BookCta onBook={onBook} depts={depts.data} />
      <Contact s={s} />
      <footer className="bg-slate-900 text-white py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <Logo light /><p className="text-xs text-slate-400 flex items-center gap-1"><Activity className="w-3 h-3" /> © 2026 CareFlow Hospital Management System. Demo prototype with synthetic data.</p>
        </div>
      </footer>
      {sos && <SosDialog open onClose={() => setSos(null)} phone={s.emergency_phone} sos={sos === "sos"} />}
    </div>
  );
}
