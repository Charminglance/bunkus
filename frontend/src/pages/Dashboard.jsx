import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { dashboardAPI, announcementAPI, roomRequestAPI, feesAPI, leaveAPI, hostelAPI, roomAPI, studentAPI } from '../api';
import { Spinner, StatusBadge } from '../components/common/UI';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { BedDouble, Wallet, PlaneTakeoff, Megaphone, Plus, Brain, MessageSquareWarning, Users, CalendarCheck, UserCheck2, TrendingUp, RefreshCw, Building2 } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const PIE_COLORS = ['#a21caf','#e11d48','#0ea5e9','#f59e0b'];

// ─── Student Dashboard ────────────────────────────────────────────────────────
function StudentDashboard() {
  const navigate = useNavigate();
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
      setInvoices(inv.data.data.filter(i => i.status !== 'paid').slice(0, 3));
      setLeaves(lv.data.data.slice(0, 4));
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

  const totalDue   = invoices.reduce((a, i) => a + (i.amount - i.paid_amount), 0);
  const hasRoom    = profile?.room_id;
  const pendingLeaves = leaves.filter(l => l.status === 'pending').length;

  return (
    <div className="space-y-5 animate-fade-in max-w-3xl mx-auto">
      {/* Greeting */}
      <div>
        <h1 className="text-xl font-display font-bold text-gray-900">
          {new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening'},{' '}
          {profile?.user_id?.name?.split(' ')[0] || 'Student'} 👋
        </h1>
        <p className="text-sm text-gray-500">{format(new Date(), 'EEEE, dd MMMM yyyy')}</p>
      </div>

      {/* Student identity card */}
      {profile && (
        <div className="card bg-gradient-to-r from-primary-600 to-rose-500 text-white">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center text-2xl font-bold flex-shrink-0">
              {profile.user_id?.name?.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-base">{profile.user_id?.name}</p>
              <p className="text-white/80 text-sm">{profile.reg_no}</p>
              {profile.hostel_admission_no && profile.hostel_admission_no !== profile.reg_no && (
                <p className="text-white/70 text-xs">Hostel Adm: {profile.hostel_admission_no}</p>
              )}
              <p className="text-white/70 text-xs">{profile.department} · {profile.year}</p>
            </div>
            <div className="text-right flex-shrink-0">
              <p className="text-xs text-white/70">College</p>
              <p className="text-sm font-semibold">{profile.college_id?.name}</p>
            </div>
          </div>
        </div>
      )}

      {/* My Room card */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
            <BedDouble size={15} className="text-primary-500" /> My Room
          </h3>
          {hasRoom && (
            <button onClick={() => navigate('/room-requests')} className="text-xs text-primary-600 hover:underline">
              Request Change →
            </button>
          )}
        </div>

        {hasRoom ? (
          <div className="bg-green-50 border border-green-200 rounded-xl p-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                ['Hostel',  profile.hostel_id?.name || '—'],
                ['Room',    `#${profile.room_id?.room_number || '—'}`],
                ['Bed',     profile.bed_id?.bed_label || '—'],
                ['Capacity', profile.room_id ? `${profile.room_id.capacity - profile.room_id.occupied}/${profile.room_id.capacity} free` : '—'],
              ].map(([l, v]) => (
                <div key={l}>
                  <p className="text-xs text-gray-400 uppercase tracking-wider">{l}</p>
                  <p className="font-semibold text-gray-800 mt-0.5">{v}</p>
                </div>
              ))}
            </div>
          </div>
        ) : myApp ? (
          <div className={`${myApp.status === 'allocated' || myApp.status === 'approved' ? 'bg-green-50 border-green-200' : 'bg-yellow-50 border-yellow-200'} border rounded-xl p-4 flex items-center justify-between`}>
            <div>
              <p className={`text-sm font-semibold ${myApp.status === 'allocated' || myApp.status === 'approved' ? 'text-green-800' : 'text-yellow-800'}`}>
                {myApp.status === 'allocated' || myApp.status === 'approved' ? 'Room Application Approved & Allocated' : 'Room Application Pending'}
              </p>
              <p className={`text-xs ${myApp.status === 'allocated' || myApp.status === 'approved' ? 'text-green-600' : 'text-yellow-600'} mt-0.5`}>
                Applied for: {myApp.preferred_hostel_id?.name || 'Any hostel'} {myApp.allocated_room_id ? `· Room: #${myApp.allocated_room_id.room_number || ''}` : ''} · Status: <strong>{myApp.status}</strong>
              </p>
            </div>
            <StatusBadge status={myApp.status} />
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

            <button onClick={() => navigate('/rooms/apply')} className="btn-primary w-full justify-center">
              <Plus size={14} /> Apply for a Room
            </button>
          </div>
        )}
      </div>

      {/* Quick stats row */}
      <div className="grid grid-cols-3 gap-3">
        <div className={`card text-center ${totalDue > 0 ? 'bg-red-50' : 'bg-green-50'} cursor-pointer`} onClick={() => navigate('/fees')}>
          <p className={`text-lg font-bold ${totalDue > 0 ? 'text-red-700' : 'text-green-700'}`}>
            ₹{totalDue > 999 ? `${(totalDue/1000).toFixed(1)}k` : totalDue}
          </p>
          <p className="text-xs text-gray-500 mt-0.5">Fees Due</p>
        </div>
        <div className="card text-center bg-purple-50 cursor-pointer" onClick={() => navigate('/leave')}>
          <p className="text-lg font-bold text-primary-700">{pendingLeaves}</p>
          <p className="text-xs text-gray-500 mt-0.5">Pending Leaves</p>
        </div>
        <div className="card text-center bg-blue-50 cursor-pointer" onClick={() => navigate('/announcements')}>
          <p className="text-lg font-bold text-blue-700">{announcements.length}</p>
          <p className="text-xs text-gray-500 mt-0.5">Notices</p>
        </div>
      </div>

      {/* Notice Board */}
      {announcements.length > 0 && (
        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
              <Megaphone size={15} className="text-primary-500" /> Notice Board
            </h3>
            <button onClick={() => navigate('/announcements')} className="text-xs text-primary-600 hover:underline">View all →</button>
          </div>
          <div className="space-y-2">
            {announcements.map(ann => (
              <div key={ann._id} className={`p-3 rounded-xl border ${ann.type === 'urgent' ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-100'}`}>
                <div className="flex items-start gap-2">
                  <span className="text-base flex-shrink-0">
                    {{ general:'📢', urgent:'🚨', mess:'🍽️', maintenance:'🔧', holiday:'🎉', event:'📅', fees:'💳' }[ann.type] || '📢'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-800">{ann.title}</p>
                    <p className="text-xs text-gray-500 truncate">{ann.body}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{formatDistanceToNow(new Date(ann.createdAt), { addSuffix: true })}</p>
                  </div>
                </div>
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
              <PlaneTakeoff size={15} /> My Leaves
            </h3>
            <button onClick={() => navigate('/leave')} className="text-xs text-primary-600 hover:underline">All leaves →</button>
          </div>
          <div className="space-y-2">
            {leaves.map(l => (
              <div key={l._id} className="flex items-center gap-3 p-2.5 bg-gray-50 rounded-xl">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold capitalize">{l.leave_type?.replace('_', ' ')}</p>
                  <p className="text-xs text-gray-400">
                    {format(new Date(l.start_datetime), 'dd MMM')} → {format(new Date(l.end_datetime), 'dd MMM')}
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
            <button onClick={() => navigate('/fees')} className="text-xs text-primary-600 hover:underline">Pay now →</button>
          </div>
          <div className="space-y-2">
            {invoices.map(inv => (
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

  const fetch = () => {
    setLoading(true);
    dashboardAPI.get().then(r => setData(r.data.data)).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, []);

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;

  const { stats = {}, recentLogs = [], pendingLeaveList = [], recentComplaints = [], feetrend = [] } = data || {};
  const feeTrendData = (feetrend || []).map(f => ({ month: MONTHS[(f._id?.month || 1) - 1], amount: f.total || 0 }));

  return (
    <div className="animate-fade-in space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-gray-900">
            {new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening'},{' '}
            {user?.name?.split(' ')[0]} 👋
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">{format(new Date(), 'EEEE, dd MMMM yyyy')}</p>
        </div>
        <button onClick={fetch} className="btn-secondary text-xs py-1.5"><RefreshCw size={13} /></button>
      </div>

      {/* Super admin */}
      {isRole('super_admin') && (
        <div className="grid grid-cols-3 gap-4">
          {[{ l:'Colleges', v:data?.colleges, i:Building2, c:'purple' }, { l:'Students', v:data?.students, i:Users, c:'blue' }, { l:'Rooms', v:data?.rooms, i:BedDouble, c:'green' }].map(s => (
            <div key={s.l} className="card flex items-center gap-4">
              <div className={`w-11 h-11 rounded-2xl bg-${s.c}-100 text-${s.c}-600 flex items-center justify-center flex-shrink-0`}><s.i size={20} /></div>
              <div><p className="text-2xl font-bold text-gray-800">{s.v ?? '—'}</p><p className="text-xs text-gray-500">{s.l}</p></div>
            </div>
          ))}
        </div>
      )}

      {/* Warden/Admin stats */}
      {!isRole('super_admin') && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { l:'Total Students',    v:stats.totalStudents,   sub:`${stats.activeAllocations || 0} allocated`,  icon:Users,                  c:'purple' },
            { l:'Available Rooms',   v:stats.availableRooms,  sub:`${stats.fullRooms || 0} full`,               icon:BedDouble,              c:'green' },
            { l:'Today Present',     v:stats.todayPresent,    sub:`${stats.todayAbsent || 0} absent`,           icon:CalendarCheck,          c:'blue' },
            { l:'Pending Leaves',    v:stats.pendingLeaves,   sub:'Need review',                                icon:PlaneTakeoff,           c:'orange' },
            { l:'Open Complaints',   v:stats.openComplaints,  sub:'Unresolved',                                 icon:MessageSquareWarning,   c:'rose' },
            { l:'Today Visitors',    v:stats.todayVisitors,   sub:'Signed in',                                  icon:UserCheck2,             c:'yellow' },
            { l:'Unpaid Invoices',   v:stats.unpaidInvoices,  sub:'Outstanding',                                icon:Wallet,                 c:'rose' },
            { l:'AI Flags',          v:stats.openFlags,       sub:'Needs review',                               icon:Brain,                  c:'purple' },
          ].map(s => (
            <div key={s.l} className="card flex items-center gap-3">
              <div className={`w-11 h-11 rounded-2xl bg-${s.c || 'gray'}-100 text-${s.c || 'gray'}-600 flex items-center justify-center flex-shrink-0`}>
                <s.icon size={20} />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-gray-500 mb-0.5">{s.l}</p>
                <p className="text-xl font-bold text-gray-800">{s.v ?? '—'}</p>
                {s.sub && <p className="text-xs text-gray-400">{s.sub}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Charts */}
      {!isRole('super_admin', 'mess_admin') && feeTrendData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="card lg:col-span-2">
            <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2"><TrendingUp size={15} /> Fee Collection — Last 6 Months</h3>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={feeTrendData}>
                <defs>
                  <linearGradient id="fg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#a21caf" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#a21caf" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3e8ff" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9ca3af' }} />
                <YAxis tickFormatter={v => `₹${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11, fill: '#9ca3af' }} />
                <Tooltip formatter={v => [`₹${v.toLocaleString('en-IN')}`, 'Collected']} />
                <Area type="monotone" dataKey="amount" stroke="#a21caf" strokeWidth={2.5} fill="url(#fg)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="card">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">Today's Attendance</h3>
            <ResponsiveContainer width="100%" height={160}>
              <PieChart>
                <Pie
                  data={[{ name: 'Present', value: stats.todayPresent || 0 }, { name: 'Absent', value: stats.todayAbsent || 0 }]}
                  cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={3} dataKey="value"
                >
                  {PIE_COLORS.map((c, i) => <Cell key={i} fill={c} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-1.5 mt-2">
              {[{ name:'Present', v:stats.todayPresent||0 }, { name:'Absent', v:stats.todayAbsent||0 }].map((item, i) => (
                <div key={item.name} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: PIE_COLORS[i] }} />
                    <span className="text-gray-600">{item.name}</span>
                  </div>
                  <span className="font-bold text-gray-800">{item.v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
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
              <button onClick={() => navigate('/leave')} className="text-xs text-primary-600 hover:underline">Review all →</button>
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
            <button onClick={() => navigate('/complaints')} className="text-xs text-primary-600 hover:underline">View all →</button>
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
