import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dashboardAPI, announcementAPI, roomRequestAPI, feesAPI, leaveAPI, hostelAPI, roomAPI, studentAPI } from '../api';
import { Spinner, StatCard, StatusBadge } from '../components/common/UI';
import { useProfileGate } from '../components/common/ProfileGate';
import { ArrowRight, BedDouble, Wallet, PlaneTakeoff, Megaphone, Plus, Brain, MessageSquareWarning, Users, CalendarCheck, UserCheck2, RefreshCw, Building2 } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';

const DashboardCharts = lazy(() => import('../components/dashboard/DashboardCharts'));

function DashboardHeader({ name, children }) {
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = name?.trim().replace(/^(?:(?:mrs?|ms|miss|mx|dr|prof|rev)(?:\.\s*|\s+|$))+/i, '').split(/\s+/)[0];

  return (
    <header className="dashboard-hero animate-slide-in">
      <div className="min-w-0">
        <time dateTime={format(now, 'yyyy-MM-dd')} className="text-sm font-medium text-slate-600">
          {format(now, 'EEEE, d MMMM yyyy')}
        </time>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 [overflow-wrap:anywhere] sm:text-[2rem]">
          {greeting}{firstName ? ', ' + firstName : ''}
        </h1>
      </div>
      {children}
    </header>
  );
}

function DashboardShortcut({ to, label, value, icon: Icon, tone }) {
  return (
    <Link to={to} className="dashboard-shortcut">
      <div className="flex items-center justify-between gap-1">
        <span className={'grid size-7 shrink-0 place-items-center rounded-md sm:size-8 ' + tone}>
          <Icon size={15} aria-hidden="true" />
        </span>
        <ArrowRight size={14} className="dashboard-shortcut-arrow shrink-0 text-slate-500" aria-hidden="true" />
      </div>
      <div>
        <p className="text-xs font-medium leading-tight text-slate-600">{label}</p>
        <p className="mt-1 text-lg font-semibold leading-none tabular-nums text-slate-900 [overflow-wrap:anywhere] sm:text-2xl">{value}</p>
      </div>
    </Link>
  );
}

// ─── Student Dashboard ────────────────────────────────────────────────────────
function StudentDashboard() {
  const navigate = useNavigate();
  const { canProceed } = useProfileGate();
  const [profile, setProfile] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [leaves,   setLeaves]   = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [myApp,  setMyApp]   = useState(null);
  const [rooms,  setRooms]   = useState([]);
  const [hostels, setHostels] = useState([]);
  const [selectedHostel, setSelectedHostel] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      studentAPI.me().catch(() => ({ data: { data: null } })),
      feesAPI.invoices(),
      leaveAPI.list(),
      announcementAPI.list({ limit: 4 }),
      hostelAPI.list(),
      roomRequestAPI.listApps({ limit: 1 }).catch(() => ({ data: { data: [] } })),
    ]).then(([me, inv, lv, ann, h, apps]) => {
      setProfile(me.data.data);
      setInvoices(inv.data.data.filter(i => i.status !== 'paid'));
      setLeaves(lv.data.data);
      setAnnouncements(ann.data.data.slice(0, 4));
      setHostels(h.data.data);
      if (apps.data.data.length) setMyApp(apps.data.data[0]);
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (selectedHostel) {
      roomAPI.list({ hostel_id: selectedHostel, status: 'available', limit: 40 })
        .then(r => setRooms(r.data.data));
    }
  }, [selectedHostel]);

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;

  const totalDue   = invoices.reduce((sum, invoice) => sum + Math.max(0, invoice.amount - (invoice.paid_amount ?? 0)), 0);
  const hasRoom    = profile?.room_id;
  const pendingLeaves = leaves.filter(l => l.status === 'pending').length;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <DashboardHeader name={profile?.user_id?.name}>
        {profile && (
          <Link to="/profile" aria-label="Open my profile" className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-primary-200 hover:bg-primary-50 sm:max-w-[45%]">
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <p className="text-sm font-semibold">{profile.user_id?.name || 'My profile'}</p>
              <p className="text-xs leading-relaxed text-slate-600">
                {[profile.reg_no, profile.department, profile.year].filter(Boolean).join(' · ')}
              </p>
              {profile.hostel_admission_no && profile.hostel_admission_no !== profile.reg_no && (
                <p className="text-xs leading-relaxed text-slate-600">Hostel admission {profile.hostel_admission_no}</p>
              )}
              {profile.college_id?.name && <p className="text-xs leading-relaxed text-slate-600">{profile.college_id.name}</p>}
            </div>
            <ArrowRight size={16} className="shrink-0 text-primary-700" aria-hidden="true" />
          </Link>
        )}
      </DashboardHeader>

      <nav aria-label="Student shortcuts" className="grid grid-cols-3 gap-2 sm:gap-4">
        <DashboardShortcut to="/fees" label="Fees due" value={`₹${totalDue.toLocaleString('en-IN')}`}
          icon={Wallet} tone={totalDue > 0 ? 'bg-amber-100 text-amber-900' : 'bg-teal-100 text-teal-900'} />
        <DashboardShortcut to="/my-leave" label="Pending leave" value={pendingLeaves}
          icon={PlaneTakeoff} tone="bg-blue-100 text-blue-900" />
        <DashboardShortcut to="/announcements" label="Recent notices" value={announcements.length}
          icon={Megaphone} tone="bg-slate-100 text-slate-800" />
      </nav>

      {/* My Room card */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
            <BedDouble size={15} className="text-primary-500" /> My Room
          </h3>
          {hasRoom && (
            <button onClick={() => { if (canProceed()) navigate('/rooms/change'); }} className="text-xs text-primary-600 hover:underline">
              Request a room change
            </button>
          )}
        </div>

        {hasRoom ? (
          <div className="bg-green-50 border border-green-200 rounded-xl p-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                ['Hostel',  profile.hostel_id?.name || 'Unavailable'],
                ['Room',    profile.room_id?.room_number ?? 'Not assigned'],
                ['Bed',     profile.bed_id?.bed_label || 'Unavailable'],
                ['Capacity', profile.room_id ? `${profile.room_id.capacity - profile.room_id.occupied}/${profile.room_id.capacity} free` : 'Unavailable'],
              ].map(([l, v]) => (
                <div key={l}>
                  <p className="text-xs text-gray-400 uppercase tracking-wider">{l}</p>
                  <p className="font-semibold text-gray-800 mt-0.5">{v}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-center">
              <BedDouble size={28} className="mx-auto text-gray-300 mb-2" />
              <p className="text-sm text-gray-500">No room allocated yet</p>
              <p className="text-xs text-gray-400">Browse available rooms below and apply</p>
            </div>

            {/* Room browser */}
            <select className="input" value={selectedHostel} onChange={e => setSelectedHostel(e.target.value)}>
              <option value="">Choose a hostel to browse rooms...</option>
              {hostels.map(h => <option key={h._id} value={h._id}>{h.name} ({h.gender})</option>)}
            </select>

            {selectedHostel && (
              <>
                {rooms.length === 0
                  ? <p className="text-xs text-gray-400 text-center py-3">No available rooms in this hostel</p>
                  : (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-40 overflow-y-auto">
                      {rooms.map(room => (
                        <div key={room._id} className="border border-green-200 bg-green-50 rounded-xl p-2 text-center text-xs">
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
        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
              <Megaphone size={15} className="text-primary-500" /> Notice Board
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
        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
              <PlaneTakeoff size={15} /> My leave requests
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
        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
              <Wallet size={15} /> Pending Fees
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
  const navigate = useNavigate();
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
  const metrics = isRole('super_admin') ? [
    { label: 'Colleges', value: data?.colleges, icon: Building2, color: 'teal' },
    { label: 'Students', value: data?.students, icon: Users, color: 'blue' },
    { label: 'Rooms', value: data?.rooms, icon: BedDouble, color: 'purple' },
  ] : [
    { label: 'Total students', value: stats.totalStudents, sub: (stats.activeAllocations ?? 0) + ' allocated', icon: Users, color: 'purple' },
    { label: 'Available rooms', value: stats.availableRooms, sub: (stats.fullRooms ?? 0) + ' full', icon: BedDouble, color: 'teal' },
    { label: 'Present today', value: stats.todayPresent, sub: (stats.todayAbsent ?? 0) + ' absent', icon: CalendarCheck, color: 'blue' },
    { label: 'Pending leave', value: stats.pendingLeaves, sub: 'Needs review', icon: PlaneTakeoff, color: 'yellow' },
    { label: 'Open complaints', value: stats.openComplaints, icon: MessageSquareWarning, color: 'rose' },
    { label: 'Visitors today', value: stats.todayVisitors, icon: UserCheck2, color: 'teal' },
    { label: 'Unpaid invoices', value: stats.unpaidInvoices, icon: Wallet, color: 'yellow' },
    { label: 'Open review flags', value: stats.openFlags, icon: Brain, color: 'blue' },
  ];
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
      <section aria-label="Dashboard metrics" className={'grid gap-3 ' + (isRole('super_admin') ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 md:grid-cols-4')}>
        {metrics.map(metric => <StatCard key={metric.label} {...metric} />)}
      </section>

      {!isRole('super_admin', 'mess_admin') && feetrend?.length > 0 && (
        <Suspense fallback={<div className="card grid min-h-[260px] place-items-center" role="status"><span className="sr-only">Loading charts</span><Spinner /></div>}>
          <DashboardCharts feeTrend={feetrend} present={stats.todayPresent} absent={stats.todayAbsent} />
        </Suspense>
      )}

      {/* Activity feeds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Recent Gate Activity</h3>
          <div className="space-y-2">
            {recentLogs.length === 0
              ? <p className="text-sm text-gray-400 text-center py-6">No gate activity today</p>
              : recentLogs.map(log => (
                <div key={log._id} className="flex items-center gap-3 p-2.5 bg-gray-50 rounded-xl">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${log.direction === 'in' ? 'bg-green-100 text-green-700' : 'bg-rose-100 text-rose-700'}`}>
                    {log.direction === 'in' ? '↓' : '↑'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold truncate">{log.student_id?.user_id?.name}</p>
                    <p className="text-xs text-gray-400">{log.location || 'Main Gate'}</p>
                  </div>
                  <p className="text-xs font-mono text-gray-400">{format(new Date(log.timestamp), 'HH:mm')}</p>
                </div>
              ))
            }
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-700">Pending Leave Requests</h3>
            {pendingLeaveList.length > 0 && (
              <button onClick={() => navigate('/leave')} className="text-xs text-primary-600 hover:underline">Review requests</button>
            )}
          </div>
          <div className="space-y-2">
            {pendingLeaveList.length === 0
              ? <p className="text-sm text-gray-400 text-center py-6">No pending leaves</p>
              : pendingLeaveList.map(leave => (
                <div key={leave._id} className="flex items-center gap-3 p-2.5 bg-gray-50 rounded-xl">
                  <div className="w-7 h-7 rounded-lg bg-orange-100 flex items-center justify-center flex-shrink-0">
                    <PlaneTakeoff size={14} className="text-orange-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold truncate">{leave.student_id?.user_id?.name}</p>
                    <p className="text-xs text-gray-400 capitalize">{leave.leave_type?.replace('_', ' ')} · {format(new Date(leave.start_datetime), 'dd MMM')}</p>
                  </div>
                  <button onClick={() => navigate('/leave')} className="text-xs text-primary-600 hover:underline flex-shrink-0">Review</button>
                </div>
              ))
            }
          </div>
        </div>
      </div>

      {/* Recent complaints */}
      {recentComplaints.length > 0 && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><MessageSquareWarning size={15} /> Recent Complaints</h3>
            <button onClick={() => navigate('/complaints')} className="text-xs text-primary-600 hover:underline">View all</button>
          </div>
          <div className="space-y-2">
            {recentComplaints.slice(0, 4).map(c => (
              <div key={c._id} className="flex items-center gap-3 p-2.5 bg-gray-50 rounded-xl">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold truncate">{c.title}</p>
                  <p className="text-xs text-gray-400 capitalize">{c.category} · {c.priority}</p>
                </div>
                <StatusBadge status={c.status} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { isRole } = useAuth();
  return isRole('student') ? <StudentDashboard /> : <AdminDashboard />;
}
