import React, { useState, useEffect, useRef } from 'react';
import { attendanceAPI, hostelAPI, studentAPI, attendanceExtraAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Spinner, FormField, StatusBadge } from '../components/common/UI';
import { CalendarCheck, QrCode, RefreshCw, Download, Upload, CheckCircle, XCircle, Clock, ClipboardList, BarChart2, Scan } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { CALENDAR_YEARS } from '../constants/options';

// ── STATUS pill colors ─────────────────────────────────────────────────────────
const STATUS_COLOR = { present:'bg-green-100 text-green-700', absent:'bg-red-100 text-red-700', on_leave:'bg-blue-100 text-blue-700', outing:'bg-yellow-100 text-yellow-700', not_marked:'bg-gray-100 text-gray-500' };

// ─────────────────────────────────────────────────────────────────────────────
// TAB: Gate QR Display (security / warden)
// ─────────────────────────────────────────────────────────────────────────────
function GateQRTab({ hostels }) {
  const [hostelId, setHostelId]   = useState('');
  const [direction, setDirection] = useState('in');
  const [location, setLocation]   = useState('Main Gate');
  const [qrData, setQrData]       = useState(null);
  const [generating, setGenerating] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [liveCount, setLiveCount] = useState({ in: 0, out: 0 });
  const timerRef = useRef(null);

  const generateQR = async () => {
    if (!hostelId) return toast.error('Select a hostel first');
    setGenerating(true);
    try {
      const res = await attendanceAPI.generateQR({ hostel_id:hostelId, location, direction });
      setQrData(res.data.data);
      setCountdown(120);
      // live count
      const cnt = await attendanceAPI.liveCount({ hostel_id:hostelId });
      const inC  = cnt.data.data.find(c=>c._id==='in')?.count  || 0;
      const outC = cnt.data.data.find(c=>c._id==='out')?.count || 0;
      setLiveCount({ in:inC, out:outC });
      toast.success('QR generated — display to students');
    } catch(err) { toast.error(err.response?.data?.message||'Failed'); }
    finally { setGenerating(false); }
  };

  // Countdown
  useEffect(() => {
    if (!qrData) return;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setCountdown(c => { if (c<=1) { clearInterval(timerRef.current); return 0; } return c-1; }), 1000);
    return () => clearInterval(timerRef.current);
  }, [qrData]);

  const min = Math.floor(countdown/60), sec = countdown%60;
  const pct = (countdown/120)*100;

  return (
    <div className="space-y-5 max-w-lg mx-auto">
      <div className="card space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Setup Gate QR</h3>
        <FormField label="Hostel" required>
          <select className="input" value={hostelId} onChange={e=>setHostelId(e.target.value)}>
            <option value="">Select hostel...</option>
            {hostels.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}
          </select>
        </FormField>
        <FormField label="Checkpoint / Location">
          <input className="input" value={location} onChange={e=>setLocation(e.target.value)} placeholder="Main Gate, Block A Gate..." />
        </FormField>
        <div className="flex gap-2">
          {['in','out'].map(d=>(
            <button key={d} onClick={()=>setDirection(d)}
              className={`flex-1 py-2.5 rounded-xl font-semibold text-sm transition-all ${direction===d?(d==='in'?'bg-green-500 text-white shadow':'bg-rose-500 text-white shadow'):'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
              {d==='in'?'↓ Entry':'↑ Exit'}
            </button>
          ))}
        </div>
        <button onClick={generateQR} disabled={generating||!hostelId} className="btn-primary w-full justify-center py-3">
          {generating?<Spinner size="sm"/>:<QrCode size={18}/>} {qrData?'Refresh QR (2 min)':'Generate Gate QR'}
        </button>
        <p className="text-xs text-gray-400 text-center">QR expires every 2 minutes (anti-cheat). Students scan this on their phone.</p>
      </div>

      {qrData && (
        <div className="card text-center space-y-4">
          <div className="flex items-center justify-between px-2">
            <div className="text-left">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">{qrData.location}</p>
              <p className={`text-sm font-bold ${direction==='in'?'text-green-600':'text-rose-600'}`}>{direction==='in'?'↓ ENTRY':'↑ EXIT'}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-400">Expires in</p>
              <p className={`text-2xl font-bold font-mono ${countdown<30?'text-rose-500 animate-pulse':'text-gray-800'}`}>{String(min).padStart(2,'0')}:{String(sec).padStart(2,'0')}</p>
            </div>
          </div>

          <div className="relative inline-flex justify-center">
            <svg className="absolute top-2 right-2 w-7 h-7 -rotate-90" viewBox="0 0 28 28">
              <circle cx="14" cy="14" r="11" stroke="#e9d5ff" strokeWidth="3" fill="none"/>
              <circle cx="14" cy="14" r="11" stroke="#a21caf" strokeWidth="3" fill="none" strokeDasharray={`${2*Math.PI*11}`} strokeDashoffset={`${2*Math.PI*11*(1-pct/100)}`} strokeLinecap="round"/>
            </svg>
            <img src={qrData.qr_image} alt="Gate QR" className="w-64 h-64 rounded-2xl shadow-lg border-4 border-purple-100" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-green-50 rounded-xl p-3 text-center">
              <p className="text-xl font-bold text-green-700">{liveCount.in}</p>
              <p className="text-xs text-green-600">Entered today</p>
            </div>
            <div className="bg-rose-50 rounded-xl p-3 text-center">
              <p className="text-xl font-bold text-rose-700">{liveCount.out}</p>
              <p className="text-xs text-rose-600">Exited today</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB: Daily Roll Call (WARDEN ONLY)
// ─────────────────────────────────────────────────────────────────────────────
function RollCallTab({ hostels }) {
  const [hostelId, setHostelId]   = useState('');
  const [date, setDate]           = useState(new Date().toISOString().split('T')[0]);
  const [students, setStudents]   = useState([]);
  const [rollCall, setRollCall]   = useState([]);
  const [loading, setLoading]     = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [existingRecords, setExistingRecords] = useState([]);

  const loadStudents = async () => {
    if (!hostelId) return toast.error('Select a hostel');
    setLoading(true);
    try {
      const [studRes, attRes] = await Promise.all([
        studentAPI.list({ hostel_id:hostelId, is_active:true, limit:500 }),
        attendanceAPI.daily({ hostel_id:hostelId, date }),
      ]);
      const studs = studRes.data.data;
      const existing = attRes.data.data;
      setExistingRecords(existing);

      const existMap = {};
      existing.forEach(r => { existMap[r.student_id?._id?.toString()] = r.status; });

      setRollCall(studs.map(s => ({
        student_id: s._id,
        name:       s.user_id?.name || 'Unknown',
        reg_no:     s.reg_no,
        room:       s.room_id?.room_number || '—',
        status:     existMap[s._id?.toString()] || 'present',
        remarks:    '',
      })));
    } catch(err) { toast.error('Failed to load students'); }
    finally { setLoading(false); }
  };

  const submitRollCall = async () => {
    if (rollCall.length === 0) return toast.error('Load students first');
    setSubmitting(true);
    try {
      await attendanceAPI.markDaily({ records: rollCall, date, hostel_id: hostelId });
      toast.success(`Roll call saved for ${format(new Date(date),'dd MMM yyyy')}`);
    } catch { toast.error('Failed to save'); }
    finally { setSubmitting(false); }
  };

  const markAll = (status) => setRollCall(rc => rc.map(r => ({ ...r, status })));
  const setStatus = (i, status) => setRollCall(rc => rc.map((r,j) => j===i ? { ...r, status } : r));

  const counts = { present:rollCall.filter(r=>r.status==='present').length, absent:rollCall.filter(r=>r.status==='absent').length, on_leave:rollCall.filter(r=>r.status==='on_leave').length, outing:rollCall.filter(r=>r.status==='outing').length };

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-[160px]">
          <label className="label">Hostel</label>
          <select className="input" value={hostelId} onChange={e=>setHostelId(e.target.value)}>
            <option value="">Select hostel...</option>
            {hostels.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}
          </select>
        </div>
        <div className="flex-1 min-w-[140px]">
          <label className="label">Date</label>
          <input type="date" className="input" value={date} onChange={e=>setDate(e.target.value)} />
        </div>
        <button onClick={loadStudents} disabled={loading} className="btn-secondary">
          {loading?<Spinner size="sm"/>:<ClipboardList size={15}/>} Load Students
        </button>
        {rollCall.length > 0 && (
          <button onClick={submitRollCall} disabled={submitting} className="btn-primary">
            {submitting?<Spinner size="sm"/>:<CheckCircle size={15}/>} Save Roll Call
          </button>
        )}
      </div>

      {rollCall.length > 0 && (
        <>
          {/* Summary bar */}
          <div className="grid grid-cols-4 gap-2">
            {[['Present',counts.present,'bg-green-50 text-green-700'],['Absent',counts.absent,'bg-red-50 text-red-700'],['On Leave',counts.on_leave,'bg-blue-50 text-blue-700'],['Outing',counts.outing,'bg-yellow-50 text-yellow-700']].map(([l,v,c])=>(
              <div key={l} className={`card text-center py-2 ${c}`}>
                <p className="text-xl font-bold">{v}</p><p className="text-xs font-medium">{l}</p>
              </div>
            ))}
          </div>

          {/* Bulk actions */}
          <div className="card flex items-center gap-3 flex-wrap">
            <p className="text-xs font-semibold text-gray-500">Mark all as:</p>
            {['present','absent','on_leave','outing'].map(s=>(
              <button key={s} onClick={()=>markAll(s)} className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize ${STATUS_COLOR[s]}`}>
                {s.replace('_',' ')}
              </button>
            ))}
          </div>

          {/* Student list */}
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead><tr>
                  <th className="table-head">Student</th>
                  <th className="table-head">Room</th>
                  <th className="table-head">Status</th>
                  <th className="table-head">Remarks</th>
                </tr></thead>
                <tbody>
                  {rollCall.map((s,i) => (
                    <tr key={s.student_id} className={`border-t border-gray-100 ${s.status==='absent'?'bg-red-50/40':''}`}>
                      <td className="table-cell">
                        <p className="text-sm font-semibold">{s.name}</p>
                        <p className="text-xs text-gray-400">{s.reg_no}</p>
                      </td>
                      <td className="table-cell text-sm">{s.room}</td>
                      <td className="table-cell">
                        <div className="flex gap-1 flex-wrap">
                          {['present','absent','on_leave','outing'].map(st=>(
                            <button key={st} onClick={()=>setStatus(i,st)}
                              className={`px-2 py-1 rounded-lg text-xs font-semibold transition-all capitalize ${s.status===st?`ring-2 ring-offset-1 ${STATUS_COLOR[st]}`:' bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                              {st==='present'?'P':st==='absent'?'A':st==='on_leave'?'L':'O'}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="table-cell">
                        <input className="input py-1 text-xs" placeholder="Optional remark..." value={s.remarks}
                          onChange={e=>setRollCall(rc=>rc.map((r,j)=>j===i?{...r,remarks:e.target.value}:r))} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB: Attendance Sheet (multi-day view + export)
// ─────────────────────────────────────────────────────────────────────────────
function SheetTab({ hostels }) {
  const [hostelId, setHostelId]     = useState('');
  const [startDate, setStartDate]   = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]);
  const [endDate, setEndDate]       = useState(new Date().toISOString().split('T')[0]);
  const [sheet, setSheet]           = useState(null);
  const [dates, setDates]           = useState([]);
  const [loading, setLoading]       = useState(false);
  const [exporting, setExporting]   = useState(false);

  const loadSheet = async () => {
    if (!startDate||!endDate) return toast.error('Select date range');
    setLoading(true);
    try {
      const res = await attendanceExtraAPI.sheet({ start_date:startDate, end_date:endDate, ...(hostelId?{ hostel_id:hostelId }:{}) });
      setSheet(res.data.data);
      setDates(res.data.dates);
    } catch(err) { toast.error(err.response?.data?.message||'Failed to load sheet'); }
    finally { setLoading(false); }
  };

  const exportSheet = async () => {
    setExporting(true);
    try {
      attendanceExtraAPI.export({ start_date:startDate, end_date:endDate, ...(hostelId?{ hostel_id:hostelId }:{}) }, `attendance_${startDate}_${endDate}.xlsx`);
      toast.success('Downloading...');
    } catch { toast.error('Export failed'); }
    finally { setTimeout(()=>setExporting(false),2000); }
  };

  const STATUS_CODE = { present:'P', absent:'A', on_leave:'L', outing:'O', not_marked:'—' };
  const STATUS_BG   = { present:'bg-green-100 text-green-700', absent:'bg-red-100 text-red-700', on_leave:'bg-blue-100 text-blue-700', outing:'bg-yellow-100 text-yellow-700', not_marked:'bg-gray-50 text-gray-400' };

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap gap-3 items-end">
        <div>
          <label className="label">Hostel (optional)</label>
          <select className="input" value={hostelId} onChange={e=>setHostelId(e.target.value)}>
            <option value="">All Hostels</option>
            {hostels.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">From</label>
          <input type="date" className="input" value={startDate} onChange={e=>setStartDate(e.target.value)} />
        </div>
        <div>
          <label className="label">To</label>
          <input type="date" className="input" value={endDate} onChange={e=>setEndDate(e.target.value)} />
        </div>
        <button onClick={loadSheet} disabled={loading} className="btn-secondary">
          {loading?<Spinner size="sm"/>:<BarChart2 size={15}/>} Load Sheet
        </button>
        {sheet && (
          <button onClick={exportSheet} disabled={exporting} className="btn-primary">
            {exporting?<Spinner size="sm"/>:<Download size={15}/>} Export Excel
          </button>
        )}
      </div>

      {loading && <div className="flex justify-center py-12"><Spinner /></div>}

      {sheet && !loading && (
        <div className="card overflow-x-auto">
          <p className="text-xs text-gray-400 mb-3">P=Present · A=Absent · L=On Leave · O=Outing · —=Not Marked</p>
          <table className="min-w-full text-xs">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="table-head sticky left-0 bg-gray-50 z-10 min-w-[100px]">Reg No</th>
                <th className="table-head sticky left-16 bg-gray-50 z-10 min-w-[150px]">Name</th>
                <th className="table-head min-w-[120px]">Department</th>
                {dates.map(d=>(
                  <th key={d} className="table-head min-w-[52px]">{format(new Date(d),'dd')}<br/><span className="text-gray-400">{format(new Date(d),'EEE')}</span></th>
                ))}
                <th className="table-head min-w-[60px] bg-green-50">Present</th>
                <th className="table-head min-w-[60px] bg-red-50">Absent</th>
                <th className="table-head min-w-[60px]">%</th>
              </tr>
            </thead>
            <tbody>
              {sheet.map(row => (
                <tr key={row.student._id} className="border-t border-gray-100 hover:bg-purple-50/30">
                  <td className="table-cell sticky left-0 bg-white font-mono">{row.student.reg_no}</td>
                  <td className="table-cell sticky left-16 bg-white font-medium">{row.student.name}</td>
                  <td className="table-cell text-gray-500">{row.student.department}</td>
                  {dates.map(d => (
                    <td key={d} className="table-cell text-center">
                      <span className={`inline-block w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center ${STATUS_BG[row.attendance[d]]||'bg-gray-50 text-gray-400'}`}>
                        {STATUS_CODE[row.attendance[d]]||'—'}
                      </span>
                    </td>
                  ))}
                  <td className="table-cell text-center font-bold text-green-700">{row.summary.present}</td>
                  <td className="table-cell text-center font-bold text-red-600">{row.summary.absent}</td>
                  <td className="table-cell text-center font-semibold">
                    <span className={`badge ${parseFloat(row.summary.percentage)>=75?'badge-green':'badge-red'}`}>{row.summary.percentage}%</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB: Gate Logs
// ─────────────────────────────────────────────────────────────────────────────
function GateLogsTab({ hostels }) {
  const { isRole } = useAuth();
  const [logs, setLogs]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate]     = useState(new Date().toISOString().split('T')[0]);
  const [hostelId, setHostelId] = useState('');
  const [dirFilter, setDirFilter] = useState('');

  const fetch = () => {
    setLoading(true);
    const params = { date, limit:100 };
    if (hostelId)  params.hostel_id  = hostelId;
    if (dirFilter) params.direction  = dirFilter;
    attendanceAPI.getLogs(params).then(r=>setLogs(r.data.data)).finally(()=>setLoading(false));
  };

  useEffect(()=>{ fetch(); },[date, hostelId, dirFilter]);

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap gap-3">
        <input type="date" className="input max-w-[160px]" value={date} onChange={e=>setDate(e.target.value)} />
        {!isRole('student') && (
          <select className="input max-w-xs" value={hostelId} onChange={e=>setHostelId(e.target.value)}>
            <option value="">All Hostels</option>
            {hostels.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}
          </select>
        )}
        <select className="input max-w-xs" value={dirFilter} onChange={e=>setDirFilter(e.target.value)}>
          <option value="">All (In + Out)</option>
          <option value="in">Entry only</option>
          <option value="out">Exit only</option>
        </select>
        <button onClick={fetch} className="btn-secondary"><RefreshCw size={14}/> Refresh</button>
      </div>

      <div className="card overflow-hidden">
        {loading ? <div className="flex justify-center py-10"><Spinner /></div> : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead><tr>
                <th className="table-head">Student</th>
                <th className="table-head">Direction</th>
                <th className="table-head">Source</th>
                <th className="table-head">Location</th>
                <th className="table-head">Time</th>
              </tr></thead>
              <tbody>
                {logs.length === 0 && <tr><td colSpan={5} className="table-cell text-center text-gray-400 py-10">No gate logs for this filter</td></tr>}
                {logs.map(log => (
                  <tr key={log._id} className="border-t border-gray-100 hover:bg-purple-50/30">
                    <td className="table-cell">
                      <p className="text-sm font-medium">{log.student_id?.user_id?.name}</p>
                      <p className="text-xs text-gray-400">{log.student_id?.reg_no}</p>
                    </td>
                    <td className="table-cell">
                      <span className={`badge ${log.direction==='in'?'badge-green':'badge-red'}`}>{log.direction==='in'?'↓ Entry':'↑ Exit'}</span>
                    </td>
                    <td className="table-cell"><span className="badge badge-blue text-xs">{log.source?.replace('_',' ')}</span></td>
                    <td className="table-cell text-sm text-gray-600">{log.location||'Main Gate'}</td>
                    <td className="table-cell text-xs font-mono">{format(new Date(log.timestamp),'HH:mm · dd MMM')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB: Student's own attendance (student view)
// ─────────────────────────────────────────────────────────────────────────────
function MyAttendanceTab() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [logs, setLogs]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [month, setMonth]     = useState(new Date().getMonth() + 1);
  const [year, setYear]       = useState(new Date().getFullYear());
  const [studentId, setStudentId] = useState(null);

  useEffect(() => {
    studentAPI.list({ limit:1 }).then(r => {
      // for student, the list returns only their own data
      if (r.data.data.length) setStudentId(r.data.data[0]._id);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    attendanceAPI.summary(studentId, { month, year })
      .then(r => { setSummary(r.data.data.summary); setLogs(r.data.data.logs); })
      .finally(() => setLoading(false));
  }, [studentId, month, year]);

  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <div className="card flex gap-3 items-center flex-wrap">
        <select className="input max-w-[120px]" value={month} onChange={e=>setMonth(parseInt(e.target.value))}>
          {MONTHS.map((m,i)=><option key={i} value={i+1}>{m}</option>)}
        </select>
        <select className="input max-w-[120px]" value={year} onChange={e=>setYear(parseInt(e.target.value))}>
          {CALENDAR_YEARS.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      {loading ? <div className="flex justify-center py-10"><Spinner /></div> : summary && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { l:'Present',   v:summary.present,  c:'bg-green-100 text-green-700' },
              { l:'Absent',    v:summary.absent,   c:'bg-red-100 text-red-700' },
              { l:'On Leave',  v:summary.onLeave,  c:'bg-blue-100 text-blue-700' },
              { l:'Outing',    v:summary.outing,   c:'bg-yellow-100 text-yellow-700' },
            ].map(s=>(
              <div key={s.l} className={`card text-center ${s.c}`}>
                <p className="text-2xl font-bold">{s.v}</p>
                <p className="text-xs font-medium">{s.l}</p>
              </div>
            ))}
          </div>

          <div className="card">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-semibold text-gray-700">Attendance Rate</p>
              <span className={`badge ${parseFloat(summary.percentage)>=75?'badge-green':'badge-red'} text-base font-bold px-4 py-1`}>{summary.percentage}%</span>
            </div>
            <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${parseFloat(summary.percentage)>=75?'bg-green-500':'bg-red-500'}`} style={{width:`${Math.min(100,parseFloat(summary.percentage))}%`}} />
            </div>
            <p className="text-xs text-gray-400 mt-1">Minimum required: 75%</p>
          </div>

          <div className="card">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Gate Logs — {MONTHS[month-1]} {year}</h3>
            {logs.length === 0 ? <p className="text-gray-400 text-center py-6 text-sm">No gate entries this month</p> : (
              <div className="space-y-2">
                {logs.map(log => (
                  <div key={log._id} className="flex items-center gap-3 p-2.5 bg-gray-50 rounded-xl">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 ${log.direction==='in'?'bg-green-100 text-green-700':'bg-rose-100 text-rose-700'}`}>{log.direction==='in'?'↓':'↑'}</span>
                    <div className="flex-1">
                      <p className="text-xs text-gray-600">{log.direction==='in'?'Entry':'Exit'} — {log.location||'Main Gate'}</p>
                    </div>
                    <p className="text-xs font-mono text-gray-500">{format(new Date(log.timestamp),'dd MMM, HH:mm')}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────────────────────────────────────
export default function Attendance() {
  const { user, isRole } = useAuth();
  const [hostels, setHostels] = useState([]);
  const [tab, setTab]         = useState(isRole('student') ? 'my' : isRole('security_guard') ? 'gate' : 'roll');

  useEffect(() => { hostelAPI.list().then(r=>setHostels(r.data.data)).catch(()=>{}); }, []);

  const tabs = [
    ...(isRole('security_guard','warden','college_admin','super_admin') ? [{ id:'gate',  label:'📺 Gate QR' }] : []),
    ...(isRole('warden','college_admin','super_admin')                  ? [{ id:'roll',  label:'📋 Roll Call' }] : []),
    ...(isRole('warden','college_admin','super_admin')                  ? [{ id:'sheet', label:'📊 Attendance Sheet' }] : []),
    { id:'logs',  label:'🔵 Gate Logs' },
    ...(isRole('student')                                                ? [{ id:'my',   label:'👤 My Attendance' }] : []),
  ];

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Attendance" subtitle="Gate QR · Roll Call · Sheets · Export" />

      <div className="flex gap-1.5 overflow-x-auto bg-white rounded-2xl p-1.5 border border-purple-100 flex-nowrap">
        {tabs.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all flex-shrink-0 ${tab===t.id?'bg-primary-600 text-white shadow':'text-gray-600 hover:bg-purple-50'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab==='gate'  && <GateQRTab  hostels={hostels} />}
      {tab==='roll'  && <RollCallTab hostels={hostels} />}
      {tab==='sheet' && <SheetTab   hostels={hostels} />}
      {tab==='logs'  && <GateLogsTab hostels={hostels} />}
      {tab==='my'    && <MyAttendanceTab />}
    </div>
  );
}
