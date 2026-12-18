import React, { useState, useEffect, useRef } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import NotificationPanel from './NotificationPanel';
import {
  LayoutDashboard, Users, BedDouble, CalendarCheck, PlaneTakeoff,
  UtensilsCrossed, Wallet, MessageSquareWarning, UserCheck2,
  BarChart3, Brain, Building2, QrCode, User2, LogOut, Menu, X,
  Bell, ChevronDown, ChefHat, FileText, Megaphone,
  Star, MapPin
} from 'lucide-react';
import toast from 'react-hot-toast';
import { collegeAPI } from '../../api';

const NAV = [
  { to:'/dashboard',     icon:LayoutDashboard,    label:'Dashboard',      roles:['all'] },
  { to:'/announcements', icon:Megaphone,          label:'Notice Board',   roles:['all'] },
  { to:'/colleges',      icon:Building2,          label:'Colleges',       roles:['super_admin'] },
  { to:'/students',      icon:Users,              label:'Students',       roles:['super_admin','college_admin','warden'] },
  { to:'/rooms',         icon:BedDouble,          label:'Rooms',          roles:['super_admin','college_admin','warden'] },
  { to:'/room-requests',  icon:BedDouble,          label:'Room Requests',  roles:['super_admin','college_admin','warden'] },
  { to:'/attendance',    icon:CalendarCheck,      label:'Attendance',     roles:['super_admin','college_admin','warden','student','security_guard'] },
  { to:'/leave',         icon:PlaneTakeoff,       label:'Leave',          roles:['super_admin','college_admin','warden','security_guard'] },
  { to:'/my-leave',      icon:PlaneTakeoff,       label:'Leave',          roles:['student'] },
  { to:'/outings',       icon:MapPin,             label:'Outings',        roles:['super_admin','college_admin','warden','security_guard','staff'] },
  { to:'/my-outings',    icon:MapPin,             label:'Outings',        roles:['student'] },
  { to:'/mess',          icon:UtensilsCrossed,    label:'Mess Menu',      roles:['super_admin','college_admin','warden','mess_admin','student'] },
  { to:'/mess/admin',    icon:ChefHat,            label:'Mess Admin',     roles:['super_admin','college_admin','warden','mess_admin'] },
  { to:'/fees',          icon:Wallet,             label:'Fees',           roles:['super_admin','college_admin','warden','student'] },
  { to:'/monthly-bill',  icon:FileText,           label:'Monthly Bill',   roles:['super_admin','college_admin','warden'] },
  { to:'/complaints',    icon:MessageSquareWarning,label:'Complaints',    roles:['super_admin','college_admin','warden','student','mess_admin','staff'] },
  { to:'/visitors',      icon:UserCheck2,         label:'Visitors',       roles:['super_admin','college_admin','warden','security_guard'] },
  { to:'/qr-scanner',   icon:QrCode,             label:'QR Scanner',     roles:['super_admin','college_admin','warden','security_guard','student'] },
  { to:'/feedback',      icon:Star,               label:'Feedback',       roles:['super_admin','college_admin','warden','student'] },
  { to:'/reports',       icon:BarChart3,          label:'Reports',        roles:['super_admin','college_admin','warden'] },
  { to:'/ai-flags',      icon:Brain,              label:'Review flags',    roles:['super_admin','college_admin','warden'] },
  { to:'/staff',         icon:User2,              label:'Staff Portal',   roles:['staff'] },
];

const ROLE_META = {
  super_admin:    { label:'Super Admin',    color:'bg-violet-100 text-violet-700', dot:'bg-violet-500' },
  college_admin:  { label:'College Admin',  color:'bg-blue-100 text-blue-700',    dot:'bg-blue-500' },
  warden:         { label:'Warden',         color:'bg-teal-100 text-teal-700',    dot:'bg-teal-500' },
  mess_admin:     { label:'Mess Admin',     color:'bg-amber-100 text-amber-700',  dot:'bg-amber-500' },
  staff:          { label:'Staff',          color:'bg-teal-100 text-teal-700',    dot:'bg-teal-500' },
  student:        { label:'Student',        color:'bg-green-100 text-green-700',  dot:'bg-green-500' },
  security_guard: { label:'Security Guard', color:'bg-yellow-100 text-yellow-700',dot:'bg-yellow-500' },
};

export default function Layout() {
  const { user, logout, profileCompletion, selectedCollegeId, chooseCollege } = useAuth();
  const { unreadCount, openPanel }              = useNotifications();
  const navigate                                = useNavigate();
  const location = useLocation();
  const contentRef = useRef(null);
  const profileNoticeRef = useRef(null);
  const [profileAttempt, setProfileAttempt] = useState(null);
  const [sidebarOpen, setSidebarOpen]           = useState(false);
  const [userMenuOpen, setUserMenuOpen]         = useState(false);
  const [colleges, setColleges]                 = useState([]);
  const isSuperAdmin                            = user?.user_type === 'super_admin';
  const activeAttempt = profileAttempt?.locationKey === location.key ? profileAttempt : null;
  const completion = activeAttempt?.completion ?? profileCompletion;

  const showProfileRequirement = (requiredCompletion) => {
    setProfileAttempt({ locationKey: location.key, completion: requiredCompletion });
  };

  useEffect(() => {
    setProfileAttempt(null);
  }, [location.key]);

  useEffect(() => {
    if (!activeAttempt || !profileNoticeRef.current) return;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    contentRef.current?.scrollTo({ top: 0, behavior });
    profileNoticeRef.current.focus({ preventScroll: true });
    profileNoticeRef.current.scrollIntoView({ block: 'nearest', behavior });
  }, [activeAttempt]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    collegeAPI.list().then(r => setColleges(r.data.data || [])).catch(() => {});
  }, [isSuperAdmin]);

  const visibleNav = NAV.filter(n => n.roles.includes('all') || n.roles.includes(user?.user_type));
  const roleMeta   = ROLE_META[user?.user_type] || {};

  const handleLogout = () => { logout(); toast.success('Logged out'); navigate('/login'); };

  const SidebarInner = () => (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-4 py-4 border-b border-slate-100 flex-shrink-0">
        <img src="/hostelos-mark.png" alt="" width="36" height="36" className="shrink-0" />
        <p className="text-base font-bold tracking-tight text-slate-900">HostelOS</p>
      </div>

      {/* College badge */}
      {user?.college_id && (
        <div className="mx-3 mt-3 px-3 py-2 bg-gradient-to-r from-slate-50 to-teal-50 rounded-xl border border-slate-100 flex-shrink-0">
          <p className="text-[10px] text-gray-400 uppercase tracking-wider">Institution</p>
          <p className="text-xs font-semibold text-primary-700 truncate">{user.college_id?.name || 'Hostel'}</p>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-0.5 mt-1">
        {visibleNav.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={['/mess','/rooms'].includes(item.to)}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
          >
            <item.icon size={17} />
            <span className="text-sm">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* User footer */}
      <div className="border-t border-slate-100 p-3 flex-shrink-0">
        <div
          className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
          onClick={() => { navigate('/profile'); setSidebarOpen(false); }}
        >
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-400 to-teal-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
            {user?.name?.charAt(0)?.toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-gray-800 truncate">{user?.name}</p>
            <div className="flex items-center gap-1 mt-0.5">
              <span className={`w-1.5 h-1.5 rounded-full ${roleMeta.dot}`} />
              <span className="text-[10px] text-gray-500">{roleMeta.label}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50/80">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-56 bg-white border-r border-slate-100 flex-shrink-0 shadow-sm">
        <SidebarInner />
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-60 bg-white flex flex-col shadow-2xl animate-slide-in">
            <button onClick={() => setSidebarOpen(false)} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 z-10">
              <X size={20} />
            </button>
            <SidebarInner />
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="bg-white border-b border-slate-100 px-4 sm:px-6 flex items-center justify-between flex-shrink-0" style={{ height: '52px' }}>
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-gray-500 hover:text-gray-700 mr-2">
            <Menu size={22} />
          </button>
          <div className="flex-1" />

          <div className="flex items-center gap-2">
            {/* Super admin college selector */}
            {isSuperAdmin && (
              <div className="flex items-center gap-2 mr-1">
                <Building2 size={15} className="text-gray-400 hidden sm:block" />
                <select
                  aria-label="Select college"
                  className="input py-1.5 text-sm max-w-[200px]"
                  value={selectedCollegeId}
                  onChange={e => chooseCollege(e.target.value)}
                  title="Show data for one college"
                >
                  <option value="">All Colleges</option>
                  {colleges.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </div>
            )}
            {/* Notification bell */}
            <button
              onClick={openPanel}
              className="relative w-9 h-9 bg-slate-50 hover:bg-slate-100 rounded-xl flex items-center justify-center text-gray-500 hover:text-primary-600 transition-colors"
            >
              <Bell size={17} />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1 leading-none">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {/* User menu */}
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-slate-50 transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary-400 to-teal-600 flex items-center justify-center text-white text-xs font-bold">
                  {user?.name?.charAt(0)?.toUpperCase()}
                </div>
                <span className="hidden sm:block text-sm font-medium text-gray-700 max-w-[110px] truncate">{user?.name}</span>
                <ChevronDown size={13} className="text-gray-400" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 top-10 w-44 bg-white border border-gray-100 rounded-2xl shadow-xl z-50 py-2 animate-slide-in">
                  <button
                    onClick={() => { navigate('/profile'); setUserMenuOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-slate-50 hover:text-primary-700"
                  >
                    <User2 size={14} /> Profile
                  </button>
                  <div className="border-t border-gray-100 my-1" />
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut size={14} /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Student profile completion bar */}
        {user?.user_type === 'student' && completion && completion.percentage < 100 && (
          <section
            ref={profileNoticeRef}
            tabIndex={-1}
            aria-labelledby="profile-requirement-title"
            aria-describedby="profile-requirement-description"
            className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6 border-b shrink-0 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-amber-600 ${activeAttempt ? 'bg-amber-100 border-amber-400' : 'bg-amber-50 border-amber-200'}`}
          >
            <div className="flex-1 min-w-[10rem] text-amber-950">
              <h2 id="profile-requirement-title" className="text-sm font-semibold">Complete your profile first</h2>
              <p id="profile-requirement-description" className="text-xs">
                {activeAttempt ? 'This action requires a 100% complete profile.' : 'A 100% complete profile is required to submit requests and feedback.'}
              </p>
            </div>
            <div className="order-last sm:order-none w-full sm:w-32">
              <p className="text-xs font-semibold text-amber-900">{completion.percentage}% complete</p>
              <div role="progressbar" aria-label="Profile completion" aria-valuenow={completion.percentage} aria-valuemin={0} aria-valuemax={100}
                className="mt-1 h-2 overflow-hidden rounded-full bg-amber-200">
                <div className="h-full rounded-full bg-amber-600 transition-all" style={{ width: `${completion.percentage}%` }} />
              </div>
            </div>
            <button type="button" onClick={() => navigate('/profile')} className="btn-secondary px-3 py-2">
              Complete profile
            </button>
          </section>
        )}

        {/* Page content */}
        <main ref={contentRef} className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet context={{ completion, showProfileRequirement }} />
        </main>
      </div>

      {/* Notification panel */}
      <NotificationPanel />
    </div>
  );
}
