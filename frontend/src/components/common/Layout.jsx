import React, { useState, useEffect, useRef } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import NotificationPanel from './NotificationPanel';
import InstallAppButton from './InstallAppButton';
import {
  LayoutDashboard, Users, BedDouble, CalendarCheck, PlaneTakeoff,
  UtensilsCrossed, Wallet, MessageSquareWarning, UserCheck2,
  BarChart3, Brain, Building2, QrCode, User2, LogOut, Menu, X,
  Bell, ChevronDown, ChefHat, FileText, Megaphone,
  Star, MapPin, ArrowRight, Shirt
} from 'lucide-react';
import toast from 'react-hot-toast';
import { collegeAPI } from '../../api';
import { ROUTE_ROLES, PAGE_LABELS } from '../../constants/navigation';
import './Workspace.css';

const NAV = [
  { to:'/dashboard',     icon:LayoutDashboard,    label:'Dashboard',      roles:['all'] },
  { to:'/announcements', icon:Megaphone,          label:'Notice Board',   roles:['all'] },
  { to:'/colleges',      icon:Building2,          label:'Colleges',       roles:ROUTE_ROLES['/colleges'] },
  { to:'/students',      icon:Users,              label:'Students',       roles:ROUTE_ROLES['/students'] },
  { to:'/rooms',         icon:BedDouble,          label:'Rooms',          roles:ROUTE_ROLES['/rooms'] },
  { to:'/room-requests',  icon:BedDouble,          label:'Room Requests',  roles:ROUTE_ROLES['/room-requests'] },
  { to:'/laundry',        icon:Shirt,              label:'Laundry',        roles:ROUTE_ROLES['/laundry'] },
  { to:'/attendance',    icon:CalendarCheck,      label:'Attendance',     roles:ROUTE_ROLES['/attendance'] },
  { to:'/leave',         icon:PlaneTakeoff,       label:'Leave',          roles:ROUTE_ROLES['/leave'] },
  { to:'/my-leave',      icon:PlaneTakeoff,       label:'Leave',          roles:ROUTE_ROLES['/my-leave'] },
  { to:'/outings',       icon:MapPin,             label:'Outings',        roles:ROUTE_ROLES['/outings'] },
  { to:'/my-outings',    icon:MapPin,             label:'Outings',        roles:ROUTE_ROLES['/my-outings'] },
  { to:'/mess',          icon:UtensilsCrossed,    label:'Mess Menu',      roles:ROUTE_ROLES['/mess'] },
  { to:'/mess/admin',    icon:ChefHat,            label:'Mess Admin',     roles:ROUTE_ROLES['/mess/admin'] },
  { to:'/fees',          icon:Wallet,             label:'Fees',           roles:ROUTE_ROLES['/fees'] },
  { to:'/monthly-bill',  icon:FileText,           label:'Monthly Bill',   roles:ROUTE_ROLES['/monthly-bill'] },
  { to:'/complaints',    icon:MessageSquareWarning,label:'Complaints',    roles:ROUTE_ROLES['/complaints'] },
  { to:'/visitors',      icon:UserCheck2,         label:'Visitors',       roles:ROUTE_ROLES['/visitors'] },
  { to:'/qr-scanner',   icon:QrCode,             label:'QR Scanner',     roles:ROUTE_ROLES['/qr-scanner'] },
  { to:'/feedback',      icon:Star,               label:'Feedback',       roles:ROUTE_ROLES['/feedback'] },
  { to:'/reports',       icon:BarChart3,          label:'Reports',        roles:ROUTE_ROLES['/reports'] },
  { to:'/ai-flags',      icon:Brain,              label:'Review flags',    roles:ROUTE_ROLES['/ai-flags'] },
  { to:'/staff',         icon:User2,              label:'Staff Portal',   roles:ROUTE_ROLES['/staff'] },
];

const NAV_GROUPS = [
  { label: 'Campus', theme: 'campus', routes: ['/dashboard', '/announcements'] },
  { label: 'Residence', theme: 'residence', routes: ['/students', '/rooms', '/room-requests', '/laundry', '/profile'] },
  { label: 'Gate & requests', theme: 'gate', routes: ['/attendance', '/qr-scanner', '/leave', '/my-leave', '/outings', '/my-outings', '/visitors', '/staff'] },
  { label: 'Dining', theme: 'dining', routes: ['/mess', '/mess/admin'] },
  { label: 'Finance', theme: 'finance', routes: ['/fees', '/monthly-bill'] },
  { label: 'Support', theme: 'support', routes: ['/complaints', '/feedback'] },
  { label: 'Administration', theme: 'admin', routes: ['/reports', '/ai-flags', '/colleges'] },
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
  const openNavigationRef = useRef(null);
  const closeNavigationRef = useRef(null);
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
    contentRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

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

  const closeNavigation = () => {
    setSidebarOpen(false);
    openNavigationRef.current?.focus();
  };

  useEffect(() => {
    if (!sidebarOpen) return;
    closeNavigationRef.current?.focus();
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        openNavigationRef.current?.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  const visibleNav = NAV.filter(n => n.roles.includes('all') || n.roles.includes(user?.user_type));
  const roleMeta   = ROLE_META[user?.user_type] || {};
  const collegeName = user?.college_id?.name || user?.college_name;
  const currentPage = visibleNav.find(item => location.pathname === item.to)
    ?? visibleNav.find(item => location.pathname.startsWith(item.to + '/'));
  const pageKey = location.pathname === '/profile'
    ? '/profile'
    : location.pathname.startsWith('/rooms/') ? '/rooms' : currentPage?.to;
  const workspace = NAV_GROUPS.find(group => group.routes.includes(pageKey)) ?? NAV_GROUPS[0];
  const pageLabel = PAGE_LABELS[location.pathname] ?? currentPage?.label;
  const pageIcon = location.pathname === '/profile' ? User2 : currentPage?.icon ?? (pageKey === '/rooms' ? BedDouble : undefined);

  const handleLogout = () => { logout(); toast.success('Logged out'); navigate('/login'); };

  const sidebarContent = (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Logo */}
      <div className="app-rail-brand flex items-center gap-2.5 px-4 py-4 border-b border-[var(--app-line)] flex-shrink-0">
        <img src="/bunkus-mark.png" alt="" width="36" height="36" className="shrink-0" />
        <p className="text-base font-bold tracking-tight">Bunkus</p>
      </div>

      {/* College badge */}
      {collegeName && (
        <div className="app-rail-college mx-3 mt-3 flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5">
          <Building2 size={15} aria-hidden="true" className="shrink-0" />
          <p className="min-w-0 break-words text-xs font-semibold leading-snug">{collegeName}</p>
        </div>
      )}

      {/* Nav */}
      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-2.5 pb-3 pt-1">
        {NAV_GROUPS.map(group => {
          const items = visibleNav.filter(item => group.routes.includes(item.to));
          if (!items.length) return null;
          return (
            <div key={group.theme} className="mt-3 space-y-0.5">
              <p className="app-rail-group px-3 pb-1 text-[11px] font-semibold">{group.label}</p>
              {items.map(item => (
                <NavLink key={item.to} to={item.to} end={['/mess','/rooms'].includes(item.to)}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
                  <item.icon size={17} aria-hidden="true" />
                  <span className="text-sm">{item.label}</span>
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>

      {/* User footer */}
      <div className="border-t border-[var(--app-line)] p-3 flex-shrink-0">
        <NavLink to="/profile"
          className={({ isActive }) => `sidebar-link gap-2.5 px-2 ${isActive ? 'active' : ''}`}
          onClick={() => setSidebarOpen(false)}
        >
          <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-800 flex items-center justify-center font-bold text-sm flex-shrink-0">
            {user?.name?.charAt(0)?.toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold truncate">{user?.name}</p>
            <p className="app-rail-group mt-0.5 text-[11px]">{roleMeta.label}</p>
          </div>
        </NavLink>
      </div>
    </div>
  );

  return (
    <div className="app-shell flex overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="app-rail hidden lg:flex flex-col w-56 xl:w-[232px] border-r flex-shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-950/45" onClick={closeNavigation} />
          <aside className="app-rail relative w-60 flex flex-col shadow-2xl animate-drawer-in">
            <button ref={closeNavigationRef} type="button" aria-label="Close navigation" onClick={closeNavigation} className="toolbar-control absolute top-4 right-3 z-10">
              <X size={20} aria-hidden="true" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="app-toolbar flex h-14 shrink-0 items-center justify-between gap-2 border-b px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button ref={openNavigationRef} type="button" aria-label="Open navigation" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(true)} className="toolbar-control lg:hidden">
              <Menu size={21} aria-hidden="true" />
            </button>
            {pageLabel && <span className="truncate text-sm font-semibold text-slate-700">
              <span className="hidden sm:inline font-medium text-slate-500">{workspace.label} <span aria-hidden="true" className="mx-2 text-slate-400">/</span></span>{pageLabel}
            </span>}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Super admin college selector */}
            {isSuperAdmin && (
              <div className="flex items-center gap-2 mr-1">
                <Building2 size={15} className="text-gray-400 hidden sm:block" />
                <select
                  aria-label="Select college"
                  className="input max-w-[126px] py-1.5 text-sm sm:max-w-[200px]"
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
              type="button"
              aria-label={unreadCount ? `Notifications (${unreadCount} unread)` : 'Notifications'}
              onClick={openPanel}
              className="toolbar-control relative"
            >
              <Bell size={18} aria-hidden="true" />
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
                <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-800 flex items-center justify-center text-xs font-bold">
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
                  <InstallAppButton className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-slate-700" />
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
            className="profile-completion"
          >
            <div className="profile-completion-copy">
              <span className="profile-completion-icon" aria-hidden="true"><User2 size={18} /></span>
              <div>
                <h2 id="profile-requirement-title">Complete your profile</h2>
                <p id="profile-requirement-description">
                  {activeAttempt ? 'Finish your profile before continuing.' : 'Finish your profile to send requests and feedback.'}
                </p>
              </div>
            </div>
            <div className="profile-completion-progress">
              <span aria-hidden="true">{completion.percentage}% complete</span>
              <div className="profile-completion-meter" role="progressbar" aria-label="Profile completion"
                aria-valuenow={completion.percentage} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${completion.percentage}%` }} />
              </div>
            </div>
            <button type="button" onClick={() => navigate('/profile')} className="profile-completion-action">
              Edit profile <ArrowRight size={15} aria-hidden="true" />
            </button>
          </section>
        )}

        {user?.must_change_password && (
          <section role="status" className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 sm:px-6">
            <p className="font-medium">You are signed in with a temporary password. Update it in Profile to keep your account secure.</p>
            <button type="button" onClick={() => navigate('/profile#change-password')} className="btn-secondary py-1.5 text-xs">
              Change password
            </button>
          </section>
        )}

        {/* Page content */}
        <main ref={contentRef} data-workspace={workspace.theme} className="workspace-canvas flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet key={isSuperAdmin ? selectedCollegeId || 'all-colleges' : user?._id}
            context={{ completion, showProfileRequirement, pageIcon }} />
        </main>
      </div>

      {/* Notification panel */}
      <NotificationPanel />
    </div>
  );
}
