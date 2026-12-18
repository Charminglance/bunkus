import React, { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import NotificationPanel from './NotificationPanel';
import {
  LayoutDashboard, Users, BedDouble, CalendarCheck, PlaneTakeoff,
  UtensilsCrossed, Wallet, MessageSquareWarning, UserCheck2,
  BarChart3, Brain, Building2, QrCode, User2, LogOut, Menu, X,
  Bell, ChevronDown, Shield, ChefHat, FileText, Megaphone,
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
  { to:'/ai-flags',      icon:Brain,              label:'AI Insights',    roles:['super_admin','college_admin','warden'] },
  { to:'/staff',         icon:User2,              label:'Staff Portal',   roles:['staff'] },
];

const ROLE_META = {
  super_admin:    { label:'Super Admin',    color:'bg-violet-100 text-violet-700', dot:'bg-violet-500' },
  college_admin:  { label:'College Admin',  color:'bg-blue-100 text-blue-700',    dot:'bg-blue-500' },
  warden:         { label:'Warden',         color:'bg-pink-100 text-pink-700',    dot:'bg-pink-500' },
  mess_admin:     { label:'Mess Admin',     color:'bg-amber-100 text-amber-700',  dot:'bg-amber-500' },
  staff:          { label:'Staff',          color:'bg-teal-100 text-teal-700',    dot:'bg-teal-500' },
  student:        { label:'Student',        color:'bg-green-100 text-green-700',  dot:'bg-green-500' },
  security_guard: { label:'Security Guard', color:'bg-yellow-100 text-yellow-700',dot:'bg-yellow-500' },
};

export default function Layout() {
  const { user, logout, profileCompletion, selectedCollegeId, chooseCollege } = useAuth();
  const { unreadCount, openPanel }              = useNotifications();
  const navigate                                = useNavigate();
  const [sidebarOpen, setSidebarOpen]           = useState(false);
  const [userMenuOpen, setUserMenuOpen]         = useState(false);
  const [colleges, setColleges]                 = useState([]);
  const isSuperAdmin                            = user?.user_type === 'super_admin';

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
      <div className="flex items-center gap-2.5 px-4 py-4 border-b border-purple-100 flex-shrink-0">
        <div className="w-9 h-9 bg-gradient-to-br from-primary-600 to-rose-500 rounded-xl flex items-center justify-center shadow-md flex-shrink-0">
          <Shield size={18} className="text-white" />
        </div>
        <div>
          <p className="font-display text-base font-bold text-gray-800 leading-tight">HostelOS</p>
          <p className="text-[10px] text-gray-400 uppercase tracking-wider">Management System</p>
        </div>
      </div>

      {/* College badge */}
      {user?.college_id && (
        <div className="mx-3 mt-3 px-3 py-2 bg-gradient-to-r from-purple-50 to-rose-50 rounded-xl border border-purple-100 flex-shrink-0">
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
      <div className="border-t border-purple-100 p-3 flex-shrink-0">
        <div
          className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-purple-50 transition-colors cursor-pointer"
          onClick={() => { navigate('/profile'); setSidebarOpen(false); }}
        >
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-400 to-rose-400 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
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
      <aside className="hidden lg:flex flex-col w-56 bg-white border-r border-purple-100 flex-shrink-0 shadow-sm">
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
        <header className="bg-white border-b border-purple-100 px-4 sm:px-6 flex items-center justify-between flex-shrink-0" style={{ height: '52px' }}>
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
              className="relative w-9 h-9 bg-purple-50 hover:bg-purple-100 rounded-xl flex items-center justify-center text-gray-500 hover:text-primary-600 transition-colors"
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
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-purple-50 transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary-400 to-rose-400 flex items-center justify-center text-white text-xs font-bold">
                  {user?.name?.charAt(0)?.toUpperCase()}
                </div>
                <span className="hidden sm:block text-sm font-medium text-gray-700 max-w-[110px] truncate">{user?.name}</span>
                <ChevronDown size={13} className="text-gray-400" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 top-10 w-44 bg-white border border-gray-100 rounded-2xl shadow-xl z-50 py-2 animate-slide-in">
                  <button
                    onClick={() => { navigate('/profile'); setUserMenuOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-purple-50 hover:text-primary-700"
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
        {user?.user_type === 'student' && profileCompletion && profileCompletion.percentage < 100 && (
          <button
            onClick={() => navigate('/profile')}
            className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex items-center gap-3 text-left flex-shrink-0 hover:bg-amber-100 transition-colors"
            title="Complete your profile"
          >
            <span className="text-xs font-semibold text-amber-800 whitespace-nowrap">
              Profile {profileCompletion.percentage}% complete
            </span>
            <div className="flex-1 h-2 bg-amber-200 rounded-full overflow-hidden max-w-md">
              <div className="h-full bg-amber-500 rounded-full transition-all" style={{ width: `${profileCompletion.percentage}%` }} />
            </div>
            <span className="text-xs font-semibold text-amber-700 whitespace-nowrap">
              {profileCompletion.missing?.length || 0} item{profileCompletion.missing?.length === 1 ? '' : 's'} left · Complete now →
            </span>
          </button>
        )}

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      {/* Notification panel */}
      <NotificationPanel />
    </div>
  );
}
