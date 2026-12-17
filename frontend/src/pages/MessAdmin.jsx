import React, { useState, useEffect, useRef } from 'react';
import { messAPI, hostelAPI, messTomorrowAPI } from '../api';
import { PageHeader, Spinner, Table } from '../components/common/UI';
import { ChefHat, QrCode, RefreshCw, TrendingDown, Users, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

const MEALS = ['breakfast','lunch','snacks','dinner'];
const MEAL_ICONS = { breakfast:'🌅', lunch:'☀️', snacks:'🍎', dinner:'🌙' };
const MEAL_TIMES = { breakfast:'8:00 AM', lunch:'12:30 PM', snacks:'4:00 PM', dinner:'7:30 PM' };

export default function MessAdmin() {
  const [hostels, setHostels] = useState([]);
  const [hostelId, setHostelId] = useState('');
  const [counts, setCounts] = useState(null);
  const [trend, setTrend] = useState([]);
  const [noShows, setNoShows] = useState(null);
  const [noShowMeal, setNoShowMeal] = useState('');
  const [tomorrowData, setTomorrowData] = useState(null);
  const [showTomorrow, setShowTomorrow] = useState(false);
  const [qrData, setQrData] = useState(null);
  const [qrMeal, setQrMeal] = useState('breakfast');
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now()+24*60*60*1000).toISOString().split('T')[0];
  const countdownRef = useRef(null);

  useEffect(() => {
    hostelAPI.list().then(r => { setHostels(r.data.data); if (r.data.data.length) setHostelId(r.data.data[0]._id); });
    messAPI.trend().then(r => setTrend(r.data.data)).catch(() => {});
    return () => { if (countdownRef.current) clearInterval(countdownRef.current); };
  }, []);

  useEffect(() => {
    if (!hostelId) return;
    setLoading(true);
    messAPI.count({ date: today, hostel_id: hostelId })
      .then(r => setCounts(r.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [hostelId]);

  const generateMessQR = async () => {
    if (!hostelId) return toast.error('Select a hostel');
    try {
      const res = await messAPI.generateQR({ hostel_id: hostelId, meal: qrMeal });
      setQrData(res.data.data);
      setCountdown(120);
      if (countdownRef.current) clearInterval(countdownRef.current);
      countdownRef.current = setInterval(() => setCountdown(c => { if (c <= 1) { clearInterval(countdownRef.current); return 0; } return c - 1; }), 1000);
      toast.success('Mess QR generated!');
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };

  const loadNoShows = async (meal) => {
    setNoShowMeal(meal);
    try {
      const res = await messAPI.noShows({ date: today, meal, hostel_id: hostelId });
      setNoShows(res.data.data);
    } catch { toast.error('Failed to load no-shows'); }
  };

  // Build chart data from counts
  const chartData = counts ? MEALS.map(m => ({
    meal: MEAL_ICONS[m] + ' ' + m.charAt(0).toUpperCase() + m.slice(1),
    'Opted In': counts[m]?.opted_in || 0,
    'Attended': counts[m]?.attended || 0,
    'No Shows': counts[m]?.no_shows || 0,
    'Opted Out': counts[m]?.opted_out || 0,
  })) : [];

  // Trend chart
  const trendChartData = MEALS.map(meal => {
    const mealData = { meal: meal.charAt(0).toUpperCase() + meal.slice(1) };
    trend.filter(t => t._id.meal === meal).forEach(t => { mealData[t._id.date] = t.count; });
    return mealData;
  });

  const minutes = Math.floor(countdown / 60);
  const seconds = countdown % 60;

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Mess Admin Dashboard" subtitle={`Today — ${format(new Date(), 'EEEE, dd MMM yyyy')}`} />

      {/* Hostel selector */}
      <div className="card flex items-center gap-3 flex-wrap">
        <select className="input max-w-xs" value={hostelId} onChange={e => setHostelId(e.target.value)}>
          {hostels.map(h => <option key={h._id} value={h._id}>{h.name}</option>)}
        </select>
        <button onClick={() => { setLoading(true); messAPI.count({ date: today, hostel_id: hostelId }).then(r => setCounts(r.data.data)).finally(() => setLoading(false)); }}
          className="btn-secondary py-2"><RefreshCw size={14} /> Refresh</button>
      </div>

      {/* Today's meal cards */}
      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : counts && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {MEALS.map(meal => {
            const d = counts[meal] || {};
            const pct = d.opted_in > 0 ? Math.round((d.attended / d.opted_in) * 100) : 0;
            return (
              <div key={meal} className="card space-y-3 hover:shadow-card-hover transition-shadow">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-2xl">{MEAL_ICONS[meal]}</span>
                    <p className="text-sm font-bold text-gray-800 capitalize mt-0.5">{meal}</p>
                    <p className="text-xs text-gray-400">{MEAL_TIMES[meal]}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-primary-600">{d.opted_in || 0}</p>
                    <p className="text-xs text-gray-400">opted in</p>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  {[
                    { label: 'Attended', val: d.attended || 0, color: 'text-green-600', bg: 'bg-green-100' },
                    { label: 'Opted Out', val: d.opted_out || 0, color: 'text-gray-500', bg: 'bg-gray-100' },
                    { label: 'No-shows', val: d.no_shows || 0, color: 'text-red-600', bg: 'bg-red-100' },
                  ].map(row => (
                    <div key={row.label} className="flex items-center justify-between">
                      <span className="text-gray-500">{row.label}</span>
                      <span className={`px-2 py-0.5 rounded-full font-semibold ${row.bg} ${row.color}`}>{row.val}</span>
                    </div>
                  ))}
                </div>

                {/* Progress bar */}
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-400">Attendance rate</span>
                    <span className="font-semibold text-gray-700">{pct}%</span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${pct > 80 ? 'bg-green-500' : pct > 60 ? 'bg-yellow-500' : 'bg-red-500'}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>

                {d.no_shows > 0 && (
                  <button onClick={() => loadNoShows(meal)} className="btn-secondary py-1.5 text-xs w-full justify-center">
                    <AlertCircle size={12} /> View {d.no_shows} No-shows
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Today's Meal Breakdown</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3e8ff" />
              <XAxis dataKey="meal" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="Opted In" fill="#c4b5fd" radius={[3,3,0,0]} />
              <Bar dataKey="Attended" fill="#a21caf" radius={[3,3,0,0]} />
              <Bar dataKey="No Shows" fill="#f43f5e" radius={[3,3,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Mess QR Generator */}
        <div className="card space-y-4">
          <h3 className="text-sm font-semibold text-gray-700">Generate Mess Entry QR</h3>
          <div className="flex gap-2 flex-wrap">
            {MEALS.map(m => (
              <button key={m} onClick={() => setQrMeal(m)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${qrMeal === m ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
                {MEAL_ICONS[m]} {m}
              </button>
            ))}
          </div>
          <button onClick={generateMessQR} className="btn-primary w-full justify-center">
            <QrCode size={15} /> Generate {qrMeal} QR
          </button>

          {qrData && (
            <div className="text-center space-y-2">
              <img src={qrData.qr_image} alt="Mess QR" className="w-44 h-44 mx-auto rounded-xl border-4 border-purple-100 shadow" />
              <div className={`text-sm font-bold font-mono ${countdown < 30 ? 'text-red-500 animate-pulse' : 'text-gray-600'}`}>
                Expires: {String(minutes).padStart(2,'0')}:{String(seconds).padStart(2,'0')}
              </div>
              <p className="text-xs text-gray-400">Students scan this at mess entrance</p>
            </div>
          )}
        </div>
      </div>

      {/* Tomorrow Forecast */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-700">🔮 Tomorrow's Forecast — {format(new Date(Date.now()+24*60*60*1000),'dd MMM yyyy')}</h3>
          <button onClick={async()=>{ try{ const r=await messTomorrowAPI.get(hostelId?{hostel_id:hostelId}:{}); setTomorrowData(r.data.data); }catch{} }} className="btn-secondary text-xs py-1.5">Load</button>
        </div>
        {tomorrowData&&(
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {['breakfast','lunch','snacks','dinner'].map(meal=>{
              const d=tomorrowData[meal]||{};
              return (
                <div key={meal} className="bg-amber-50 rounded-xl p-3">
                  <p className="text-xl mb-1">{{'breakfast':'🌅','lunch':'☀️','snacks':'🍎','dinner':'🌙'}[meal]}</p>
                  <p className="text-xs font-semibold text-gray-700 capitalize">{meal}</p>
                  <p className="text-lg font-bold text-amber-700">{d.opted_in||0}</p>
                  <p className="text-xs text-gray-400">will eat</p>
                  {d.opted_out>0&&<p className="text-xs text-red-500">{d.opted_out} opted out</p>}
                  {d.menu&&<p className="text-xs text-gray-500 mt-1 italic truncate">{d.menu}</p>}
                  {d.is_special&&<span className="badge badge-purple text-xs mt-1">Special</span>}
                </div>
              );
            })}
          </div>
        )}
        {!tomorrowData&&<p className="text-xs text-gray-400 text-center py-4">Click Load to see tomorrow's forecast</p>}
      </div>

      {/* No-shows list */}
      {noShows && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-700">No-show Students — {noShowMeal} ({noShows.length})</h3>
            <button onClick={() => setNoShows(null)} className="text-xs text-gray-400 hover:text-gray-600">Close ×</button>
          </div>
          <Table
            columns={[
              { key: 'name', label: 'Name', render: (v, r) => <div><p className="font-medium text-sm">{v || r.user_id?.name}</p></div> },
              { key: 'reg_no', label: 'Reg No' },
              { key: 'phone', label: 'Phone', render: (v, r) => r.user_id?.phone || v || '—' },
            ]}
            data={noShows}
            emptyText="No no-shows recorded"
          />
        </div>
      )}
    </div>
  );
}
