import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dashboardAPI, announcementAPI, roomRequestAPI, feesAPI, leaveAPI, hostelAPI, roomAPI, studentAPI } from '../api';
import { Spinner, StatusBadge, WorkspaceArtwork } from '../components/common/UI';
import { useProfileGate } from '../components/common/ProfileGate';
import StaffOverview from '../components/dashboard/StaffOverview';
import AnimatedMetric from '../components/effects/AnimatedMetric';
import './Dashboard.css';
import { ArrowRight, BedDouble, Wallet, PlaneTakeoff, Megaphone, Plus, Users, RefreshCw, Building2 } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';

const DashboardCharts = lazy(() => import('../components/dashboard/DashboardCharts'));

function DashboardHeader({ name, children, student = false }) {
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = name?.trim().replace(/^(?:(?:mrs?|ms|miss|mx|dr|prof|rev)(?:\.\s*|\s+|$))+/i, '').split(/\s+/)[0];

  return (
    <header className={student ? 'student-dashboard-hero' : 'workspace-heading'}>
      <div className={student ? 'min-w-0 student-dashboard-greeting' : 'workspace-heading-copy'}>
        <time dateTime={format(now, 'yyyy-MM-dd')} className={student ? 'text-sm font-medium' : 'workspace-heading-detail text-sm'}>
          {format(now, 'EEEE, d MMMM yyyy')}
        </time>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 [overflow-wrap:anywhere] sm:text-[2rem]">
          {greeting}{firstName ? ', ' + firstName : ''}
        </h1>
        {!student && children && <div className="workspace-heading-actions">{children}</div>}
      </div>
      {student ? children : <WorkspaceArtwork icon={Building2} />}
      {student && (
        <div className="student-campus-art" aria-hidden="true">
          <div className="student-campus-floor" />
          <div className="student-campus-portal" />
          <div className="student-campus-pass">
            <img src="/bunkus-mark.png" alt="" width="37" height="37" />
            <span />
          </div>
        </div>
      )}
    </header>
  );
}

function DashboardShortcut({ to, label, value, icon: Icon, tone, animateCount }) {
  return (
    <Link to={to} className="dashboard-shortcut">
      {Icon && <div className="flex items-center justify-between gap-1">
        <span className={'grid size-7 shrink-0 place-items-center rounded-md sm:size-8 ' + tone}>
          <Icon size={15} aria-hidden="true" />
        </span>
        <ArrowRight size={14} className="dashboard-shortcut-arrow shrink-0 text-slate-500" aria-hidden="true" />
      </div>}
      <div>
        <p className="text-xs font-medium leading-tight text-slate-600">{label}</p>
        <p className="mt-1 text-lg font-semibold leading-none tabular-nums text-slate-900 [overflow-wrap:anywhere] sm:text-2xl">
          {animateCount ? <AnimatedMetric value={value} /> : value}
        </p>
      </div>
    </Link>
  );
}

// ─── Student Dashboard ────────────────────────────────────────────────────────
const roomApplicationMessages = {
  pending: 'Your application is waiting for the warden to review it.',
  waitlisted: 'You’ll be notified when the warden updates your application.',
  approved: 'The warden approved your application. Your room assignment will appear here.',
  rejected: 'You can apply again for an available room.',
  allocated: 'Contact the warden for your room assignment details.',
};

function RoomApplicationStatus({ application }) {
  const preference = [
    application.preferred_hostel_id?.name,
    application.preferred_room_id?.room_number && `Room ${application.preferred_room_id.room_number}`,
  ].filter(Boolean).join(' · ');

  return (
    <div className="student-room-state">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h4 className="text-sm font-semibold text-slate-900">Room application</h4>
        <StatusBadge status={application.status} />
      </div>
      {preference && <p className="mt-2 text-sm font-medium text-slate-800">{preference}</p>}
      <p className="mt-1 text-sm text-slate-700">
        {application.status === 'rejected' && application.rejection_reason
          ? application.rejection_reason
          : roomApplicationMessages[application.status]}
      </p>
    </div>
  );
}

function StudentDashboard() {
  const navigate = useNavigate();
  const { canProceed } = useProfileGate();
  const [dashboard, setDashboard] = useState({});
  const [rooms, setRooms] = useState(null);
  const [roomLoadFailed, setRoomLoadFailed] = useState(false);
  const [selectedHostel, setSelectedHostel] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setDashboard({});
    const reads = {
      profile: studentAPI.me(),
      invoices: feesAPI.invoices(),
      leaves: leaveAPI.list(),
      announcements: announcementAPI.list({ limit: 4 }),
      hostels: hostelAPI.list(),
      application: roomRequestAPI.listApps(),
    };
    for (const [key, request] of Object.entries(reads)) {
      request.then(({ data }) => {
        if (active) setDashboard(prev => ({ ...prev, [key]: { data: data.data } }));
      }).catch(() => {
        if (active) setDashboard(prev => ({ ...prev, [key]: { error: true } }));
      });
    }
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    let active = true;
    setRooms(null);
    setRoomLoadFailed(false);
    if (selectedHostel) {
      roomAPI.list({ hostel_id: selectedHostel, status: 'available', limit: 40 })
        .then(r => { if (active) setRooms(r.data.data); })
        .catch(() => { if (active) setRoomLoadFailed(true); });
    }
    return () => { active = false; };
  }, [selectedHostel, refresh]);

  const profile = dashboard.profile?.data;
  const invoices = dashboard.invoices?.data;
  const leaves = dashboard.leaves?.data;
  const announcements = dashboard.announcements?.data?.slice(0, 4) || [];
  const hostels = dashboard.hostels?.data || [];
  const applications = dashboard.application?.data;
  const myApp = applications?.find(item => ['pending', 'approved', 'waitlisted'].includes(item.status))
    ?? applications?.[0];
  const statusFor = key => dashboard[key]?.error ? 'Unavailable' : 'Loading…';
  const totalDue = invoices?.filter(invoice => invoice.status !== 'paid')
    .reduce((sum, invoice) => sum + Math.max(0, invoice.amount - (invoice.paid_amount ?? 0)), 0);
  const hasRoom    = profile?.room_id;
  const canApply = Boolean(profile && applications && (!myApp || myApp.status === 'rejected'));
  const pendingLeaves = leaves?.filter(l => l.status === 'pending').length;

  return (
    <div className="student-dashboard mx-auto max-w-5xl space-y-5">
      <DashboardHeader name={profile?.user_id?.name} student>
        {profile && (
          <Link to="/profile" aria-label="Open my profile" className="student-dashboard-profile">
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <p className="text-sm font-semibold">{profile.user_id?.name || 'My profile'}</p>
              <ul className="flex flex-wrap gap-x-3 text-xs leading-relaxed">
                {profile.reg_no && <li>{profile.reg_no}</li>}
                {profile.department && <li>{profile.department}</li>}
                {profile.year && <li>{profile.year}</li>}
              </ul>
              {profile.hostel_admission_no && profile.hostel_admission_no !== profile.reg_no && (
                <p className="text-xs leading-relaxed">Hostel admission {profile.hostel_admission_no}</p>
              )}
              {profile.college_id?.name && <p className="text-xs leading-relaxed">{profile.college_id.name}</p>}
            </div>
            <span className="student-dashboard-profile-action" aria-hidden="true">Profile</span>
          </Link>
        )}
      </DashboardHeader>

      <nav aria-label="Student shortcuts" className="student-dashboard-shortcuts grid grid-cols-3 gap-2 sm:gap-4">
        <DashboardShortcut to="/fees" label="Fees due" value={totalDue == null ? statusFor("invoices") : `₹${totalDue.toLocaleString("en-IN")}`} />
        <DashboardShortcut to="/my-leave" label="Pending leave" value={pendingLeaves ?? statusFor("leaves")} animateCount={pendingLeaves != null} />
        <DashboardShortcut to="/announcements" label="Recent notices" value={dashboard.announcements?.data ? announcements.length : statusFor("announcements")} animateCount={Boolean(dashboard.announcements?.data)} />
      </nav>

      {/* My Room card */}
      <div className="card student-dashboard-panel student-room-panel">
        <div className="flex items-center justify-between mb-3">
          <h3 className="student-dashboard-section-title">
            <BedDouble size={18} aria-hidden="true" /> My Room
          </h3>
          {hasRoom && (
            <button onClick={() => { if (canProceed()) navigate('/rooms/change'); }} className="text-xs text-primary-600 hover:underline">
              Request a room change
            </button>
          )}
        </div>

        {!hasRoom && myApp && <RoomApplicationStatus application={myApp} />}
        {(!dashboard.profile || !dashboard.application) && !hasRoom && <p role="status">Loading your room status…</p>}
        {(dashboard.profile?.error || dashboard.application?.error || dashboard.hostels?.error || dashboard.invoices?.error ||
          dashboard.leaves?.error || dashboard.announcements?.error || roomLoadFailed) && (
          <div className="student-room-state space-y-2" role="status">
            <p>Some dashboard information couldn’t load.</p>
            <button type="button" className="btn-secondary" onClick={() => setRefresh(count => count + 1)}>Try again</button>
          </div>
        )}
        {hasRoom ? (
          <div className="student-room-state grid gap-4 sm:grid-cols-[1fr_1fr] sm:items-center">
            <div>
              <p className="text-xs font-medium text-indigo-800">{profile.hostel_id?.name || 'Hostel'}</p>
              <p className="mt-1 text-xl font-bold tracking-tight text-slate-950">Room {profile.room_id.room_number ?? 'unavailable'}</p>
              {profile.bed_id?.bed_label && <p className="mt-1 text-sm text-slate-700">Bed {profile.bed_id.bed_label}</p>}
            </div>
            <div>
              <p className="text-xs font-medium text-slate-700">{profile.room_id.occupied} of {profile.room_id.capacity} beds occupied</p>
              <div className="capacity-track mt-2 bg-indigo-100" aria-hidden="true">
                <span style={{ width: `${profile.room_id.capacity ? Math.min(100, profile.room_id.occupied / profile.room_id.capacity * 100) : 0}%` }} />
              </div>
            </div>
          </div>
        ) : canApply && (
          <div className={myApp ? 'mt-3 space-y-3' : 'space-y-3'}>
            {!myApp && (
              <div className="student-room-state student-room-empty">
                <span className="student-room-icon"><BedDouble size={23} aria-hidden="true" /></span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">No room allocated yet</p>
                  <p className="mt-1 text-sm text-slate-600">Browse available rooms below and apply</p>
                </div>
              </div>
            )}

            {/* Room browser */}
            <select aria-label="Browse rooms by hostel" className="input" value={selectedHostel} onChange={e => setSelectedHostel(e.target.value)}>
              <option value="">Choose a hostel to browse rooms...</option>
              {hostels.map(h => <option key={h._id} value={h._id}>{h.name} ({h.gender})</option>)}
            </select>

            {selectedHostel && rooms && (
              <>
                {rooms.length === 0
                  ? <p className="text-xs text-gray-400 text-center py-3">No available rooms in this hostel</p>
                  : (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-40 overflow-y-auto">
                      {rooms.map(room => (
                        <div key={room._id} className="student-room-tile border border-green-200 bg-green-50 rounded-xl p-2 text-center text-xs">
                          <p className="font-bold text-gray-800">#{room.room_number}</p>
                          <p className="text-green-600">{room.capacity - room.occupied} free</p>
                        </div>
                      ))}
                    </div>
                  )}
              </>
            )}

            <button onClick={() => { if (canProceed()) navigate('/rooms/apply'); }} className="btn-primary w-full justify-center">
              <Plus size={14} /> Apply for a Room
            </button>
          </div>
        )}
      </div>

      {/* Notice Board */}
      {announcements.length > 0 && (
        <div className="card student-dashboard-panel">
          <div className="flex items-center justify-between mb-3">
            <h3 className="student-dashboard-section-title">
              <Megaphone size={18} aria-hidden="true" /> Notice Board
            </h3>
            <button onClick={() => navigate('/announcements')} className="text-xs text-primary-600 hover:underline">View all</button>
          </div>
          <div className="space-y-2">
            {announcements.map(ann => (
              <div key={ann._id} className={`p-3 rounded-xl border ${ann.type === 'urgent' ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-100'}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-gray-800">{ann.title}</p>
                  {ann.type === 'urgent' && <span className="badge badge-red">Urgent</span>}
                </div>
                <p className="text-xs text-gray-500 truncate">{ann.body}</p>
                <p className="text-xs text-gray-400 mt-0.5">{formatDistanceToNow(new Date(ann.createdAt), { addSuffix: true })}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* My Leaves */}
      {leaves.length > 0 && (
        <div className="card student-dashboard-panel">
          <div className="flex items-center justify-between mb-3">
            <h3 className="student-dashboard-section-title">
              <PlaneTakeoff size={18} aria-hidden="true" /> My leave requests
            </h3>
            <button onClick={() => navigate('/leave')} className="text-xs text-primary-600 hover:underline">View leave requests</button>
          </div>
          <div className="space-y-2">
            {leaves.slice(0, 4).map(l => (
              <div key={l._id} className="flex items-center gap-3 p-2.5 bg-gray-50 rounded-xl">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold capitalize">{l.leave_type?.replace('_', ' ')}</p>
                  <p className="text-xs text-gray-400">
                    {format(new Date(l.start_datetime), 'dd MMM')} to {format(new Date(l.end_datetime), 'dd MMM')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {l.late_return && <span className="badge badge-red text-xs">Late</span>}
                  <StatusBadge status={l.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending fees */}
      {invoices.length > 0 && (
        <div className="card student-dashboard-panel">
          <div className="flex items-center justify-between mb-3">
            <h3 className="student-dashboard-section-title">
              <Wallet size={18} aria-hidden="true" /> Pending Fees
            </h3>
            <button onClick={() => navigate('/fees')} className="text-xs text-primary-600 hover:underline">Pay fees</button>
          </div>
          <div className="space-y-2">
            {invoices.slice(0, 3).map(inv => (
              <div key={inv._id} className="flex items-center justify-between p-3 bg-red-50 border border-red-100 rounded-xl">
                <div>
                  <p className="text-xs font-semibold text-gray-800">{inv.description}</p>
                  <p className="text-xs text-gray-400">{inv.period}{inv.due_date && ` · Due ${format(new Date(inv.due_date), 'dd MMM')}`}</p>
                </div>
                <p className="font-bold text-red-600">₹{(inv.amount - inv.paid_amount).toLocaleString('en-IN')}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Admin/Staff Dashboard ────────────────────────────────────────────────────
function AdminDashboard() {
  const { user, isRole } = useAuth();
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);

  const [loadFailed, setLoadFailed] = useState(false);

  const fetch = () => {
    setLoading(true);
    setLoadFailed(false);
    dashboardAPI.get()
      .then(response => setData(response.data.data))
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, []);

  const { stats = {}, recentLogs = [], pendingLeaveList = [], recentComplaints = [], feetrend = [] } = data || {};
  const header = (
    <DashboardHeader name={user?.name}>
      <button type="button" onClick={fetch} disabled={loading} className="btn-secondary w-fit gap-2 px-3 py-2 disabled:opacity-70">
        {loading ? <Spinner size="sm" /> : <RefreshCw size={15} aria-hidden="true" />}
        {loading ? 'Refreshing' : 'Refresh dashboard'}
      </button>
    </DashboardHeader>
  );

  if (!data) {
    return <div className="mx-auto max-w-7xl space-y-5">
      {header}
      {loadFailed && <p className="card text-sm text-slate-700" role="status">Could not load the dashboard. Try refreshing.</p>}
    </div>;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {header}
      {loadFailed && <p className="card text-sm text-slate-700" role="status">Could not refresh the dashboard. Showing the last loaded data.</p>}
      {isRole('super_admin') ? (
        <nav aria-label="Campus administration" className="grid grid-cols-3 gap-2 sm:gap-4">
          <DashboardShortcut to="/colleges" label="Colleges" value={data.colleges ?? 'Unavailable'} icon={Building2} tone="bg-teal-100 text-teal-900" />
          <DashboardShortcut to="/students" label="Students" value={data.students ?? 'Unavailable'} icon={Users} tone="bg-blue-100 text-blue-900" />
          <DashboardShortcut to="/rooms" label="Rooms" value={data.rooms ?? 'Unavailable'} icon={BedDouble} tone="bg-indigo-100 text-indigo-900" />
        </nav>
      ) : (
        <StaffOverview stats={stats} recentLogs={recentLogs} pendingLeaveList={pendingLeaveList} recentComplaints={recentComplaints} />
      )}
      {!isRole('super_admin', 'mess_admin') && feetrend?.length > 0 && (
        <Suspense fallback={<div className="card grid min-h-[260px] place-items-center" role="status"><span className="sr-only">Loading charts</span><Spinner /></div>}>
          <DashboardCharts feeTrend={feetrend} />
        </Suspense>
      )}
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { isRole } = useAuth();
  return isRole('student') ? <StudentDashboard /> : <AdminDashboard />;
}
