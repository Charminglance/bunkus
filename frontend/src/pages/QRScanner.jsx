import React, { useState, useEffect, useRef } from 'react';
import { attendanceAPI, hostelAPI, messAPI } from '../api';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Spinner, FormField } from '../components/common/UI';
import { QrCode, RefreshCw, CheckCircle, XCircle, Scan, Shield, X } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

// ── Guard view: display rotating QR ──────────────────────────────────────────
function DisplayQRView({ hostels }) {
  const [hostelId, setHostelId] = useState('');
  const [direction, setDirection] = useState('in');
  const [location, setLocation]  = useState('Main Gate');
  const [qrData, setQrData]      = useState(null);
  const [generating, setGenerating] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [liveCount, setLiveCount] = useState({ in:0, out:0 });
  const timerRef = useRef(null);
  const autoRef  = useRef(null);

  const generateQR = async () => {
    if (!hostelId) return toast.error('Select a hostel');
    setGenerating(true);
    try {
      const res = await attendanceAPI.generateQR({ hostel_id:hostelId, location, direction });
      setQrData(res.data.data);
      setCountdown(120);
      const cnt = await attendanceAPI.liveCount({ hostel_id:hostelId });
      setLiveCount({ in: cnt.data.data.find(c=>c._id==='in')?.count||0, out: cnt.data.data.find(c=>c._id==='out')?.count||0 });
      toast.success('QR ready');
    } catch(err) { toast.error(err.response?.data?.message||'Failed'); }
    finally { setGenerating(false); }
  };

  // Countdown
  useEffect(()=>{
    if (!qrData) return;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(()=>setCountdown(c=>{ if(c<=1){ clearInterval(timerRef.current); return 0; } return c-1; }),1000);
    return ()=>clearInterval(timerRef.current);
  },[qrData]);

  // Auto-regenerate when expired
  useEffect(()=>{
    if (countdown === 0 && qrData) { if (autoRef.current) clearTimeout(autoRef.current); autoRef.current = setTimeout(generateQR, 500); }
    return ()=>clearTimeout(autoRef.current);
  },[countdown]);

  const min=Math.floor(countdown/60), sec=countdown%60;

  return (
    <div className="space-y-5 max-w-md mx-auto">
      <div className="card space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Configure Gate</h3>
        <FormField label="Hostel" required>
          <select className="input" value={hostelId} onChange={e=>setHostelId(e.target.value)}>
            <option value="">Select hostel...</option>
            {hostels.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}
          </select>
        </FormField>
        <FormField label="Gate / Checkpoint">
          <input className="input" value={location} onChange={e=>setLocation(e.target.value)} placeholder="Main Gate, Block A Gate..."/>
        </FormField>
        <div className="flex gap-2">
          {['in','out'].map(d=>(
            <button key={d} onClick={()=>setDirection(d)}
              aria-pressed={direction === d}
              className={`flex-1 py-2.5 rounded-xl font-semibold text-sm transition-colors motion-reduce:transition-none ${direction===d?(d==='in'?'bg-green-800 text-white shadow':'bg-rose-500 text-white shadow'):'bg-gray-100 text-gray-600'}`}>
              {d==='in'?'↓ Entry':'↑ Exit'}
            </button>
          ))}
        </div>
        <button onClick={generateQR} disabled={generating||!hostelId} className="btn-primary w-full justify-center py-3">
          {generating?<Spinner size="sm"/>:<QrCode size={18}/>} {qrData?'Regenerate QR':'Generate Gate QR'}
        </button>
      </div>

      {qrData && (
        <div className="card text-center space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-left">
              <p className="text-xs font-bold text-gray-500 uppercase">{qrData.location}</p>
              <p className={`font-bold ${direction==='in'?'text-green-600':'text-rose-600'}`}>{direction==='in'?'↓ ENTRY':'↑ EXIT'}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-400">Expires in</p>
              <p className={`text-2xl font-bold font-mono ${countdown<30?'text-rose-500 animate-pulse':'text-gray-800'}`}>{String(min).padStart(2,'0')}:{String(sec).padStart(2,'0')}</p>
              <p className="text-xs text-gray-400">Auto-refreshes</p>
            </div>
          </div>
          <img src={qrData.qr_image} alt="Gate QR" className="w-64 h-64 rounded-2xl shadow-lg border-4 border-slate-100 mx-auto"/>
          <p className="text-xs text-gray-400 bg-slate-50 rounded-xl px-3 py-2">Students can open the QR scanner and scan this screen.</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-green-50 rounded-xl p-3 text-center">
              <p className="text-xl font-bold text-green-700">{liveCount.in}</p>
              <p className="text-xs text-green-600">Entries today</p>
            </div>
            <div className="bg-rose-50 rounded-xl p-3 text-center">
              <p className="text-xl font-bold text-rose-700">{liveCount.out}</p>
              <p className="text-xs text-rose-600">Exits today</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Student: scan guard's QR screen ─────────────────────────────────────────
function StudentScanView({ meal = false }) {
  const [result, setResult]   = useState(null);
  const [loading, setLoading] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const scannerRef = useRef(null);
  const mountedRef = useRef(true);

  const stopCamera = async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner) {
      try { await scanner.stop(); } catch {}
      try { scanner.clear(); } catch {}
    }
    if (mountedRef.current) setCameraActive(false);
  };

  // Stop the camera when the user leaves this view (tab switch or route change).
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (scanner) {
        scanner.stop().catch(() => {}).finally(() => { try { scanner.clear(); } catch {} });
      }
    };
  }, []);

  const doScan = async (payload) => {
    if (loading) return;
    setLoading(true);
    setResult(null);
    try {
      const scan = meal ? messAPI.scanQR : attendanceAPI.scanQR;
      const res = await scan({ qr_payload: payload });
      setResult({ success:true, data:res.data });
      toast.success(res.data.message);
    } catch(err) {
      const msg = err.response?.data?.message || 'Scan failed';
      setResult({ success:false, message:msg });
      toast.error(msg);
    } finally { setLoading(false); }
  };

  const startCamera = async () => {
    setCameraActive(true);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const scanner = new Html5Qrcode('student-qr-reader');
      scannerRef.current = scanner;
      await scanner.start({ facingMode:'environment' }, { fps:10, qrbox:{ width:250, height:250 } },
        decoded => { stopCamera(); doScan(decoded); }, ()=>{});
    } catch {
      scannerRef.current = null;
      setCameraActive(false);
      toast.error('Camera unavailable. Use manual paste.');
    }
  };

  return (
    <div className="grid items-start gap-4 max-w-3xl mx-auto md:grid-cols-2">
      <div className="card scanner-panel text-center space-y-4">
        <div className="scanner-symbol" aria-hidden="true">
          <Scan size={32}/>
        </div>
        <div>
          <h3 className="font-semibold text-gray-800">{meal ? 'Scan the meal QR' : 'Scan the gate QR'}</h3>
          <p className="text-sm text-slate-600 mt-1">{meal ? 'Point your camera at the code displayed at the mess entrance.' : 'Point your camera at the QR code displayed at the gate by security.'}</p>
        </div>
        <div id="student-qr-reader" className="w-full rounded-xl overflow-hidden"/>
        {!cameraActive && !loading && (
          <button onClick={startCamera} className="btn-primary mx-auto justify-center">
            <QrCode size={16}/> Open Camera
          </button>
        )}
        {cameraActive && (
          <button onClick={stopCamera} className="btn-secondary mx-auto justify-center">
            <X size={16}/> Close Scanner
          </button>
        )}
        {(cameraActive || loading) && <p className="text-sm text-gray-400 animate-pulse">{cameraActive?'Scanning...':'Processing...'}</p>}
      </div>

      <div className="card space-y-2">
        <label htmlFor="student-qr-input" className="label">Paste QR content if the camera is unavailable</label>
        <form onSubmit={e=>{ e.preventDefault(); if(qrInput.trim()) { doScan(qrInput.trim()); setQrInput(''); }}} className="flex gap-2">
          <input id="student-qr-input" className="input min-w-0 flex-1" placeholder="Paste QR content here..." value={qrInput} onChange={e=>setQrInput(e.target.value)}/>
          <button type="submit" disabled={loading} className="btn-primary py-2 px-3 text-xs">{loading?<Spinner size="sm"/>:'Scan'}</button>
        </form>
      </div>

      {result && (
        <div className={`card border-2 md:col-span-2 ${result.success?'border-green-300 bg-green-50':'border-red-300 bg-red-50'}`}>
          <div className="flex items-center gap-3">
            {result.success?<CheckCircle size={28} className="text-green-500 flex-shrink-0"/>:<XCircle size={28} className="text-red-500 flex-shrink-0"/>}
            <div>
              {result.success?(
                <>
                  <p className="font-bold text-green-800">{result.data?.message}</p>
                  {!meal && result.data?.data?.timestamp && <p className="text-xs text-green-600">{result.data.data.location} · {format(new Date(result.data.data.timestamp),'HH:mm')}</p>}
                </>
              ):(
                <p className="font-medium text-red-700">{result.message}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Security: verify leave pass QR ───────────────────────────────────────────
function LeavePassView() {
  const [input,  setInput]  = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const verify = async e => {
    e.preventDefault();
    if (!input.trim()) return;
    setLoading(true);
    try {
      const res = await attendanceAPI.scanLeavePass({ qr_payload: input.trim() });
      setResult(res.data);
    } catch(err) { setResult({ valid:false, error: err.response?.data?.message||'Invalid' }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4 max-w-lg mx-auto">
      <div className="card">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">Verify Student Leave Pass</h3>
        <form onSubmit={verify} className="space-y-3">
          <textarea className="input" rows={3} placeholder="Paste the student's leave pass QR token here..." value={input} onChange={e=>setInput(e.target.value)}/>
          <button type="submit" disabled={loading} className="btn-primary w-full justify-center">
            {loading?<Spinner size="sm"/>:<Shield size={16}/>} Verify Leave Pass
          </button>
        </form>
      </div>

      {result && (
        <div className={`card border-2 ${result.valid?'border-green-300 bg-green-50':'border-red-300 bg-red-50'}`}>
          {result.data?(
            <>
              <p className="font-bold text-lg text-gray-800">{result.data.student?.name}</p>
              <p className="text-sm text-gray-500 mb-3">{result.data.student?.reg_no}</p>
              <div className="space-y-1 text-sm">
                <p className="capitalize"><strong>Leave type:</strong> {result.data.leave?.type?.replace('_',' ')}</p>
                <p><strong>Valid:</strong> {result.data.leave?.from&&format(new Date(result.data.leave.from),'dd MMM HH:mm')} to {result.data.leave?.to&&format(new Date(result.data.leave.to),'dd MMM HH:mm')}</p>
                {result.data.leave?.destination&&<p><strong>Destination:</strong> {result.data.leave.destination}</p>}
                {result.data.leave?.contact&&<p><strong>Contact:</strong> {result.data.leave.contact}</p>}
              </div>
              <div className={`mt-3 px-3 py-2 rounded-xl text-sm font-bold ${result.valid?'bg-green-200 text-green-900':'bg-red-200 text-red-900'}`}>{result.data.validity}</div>
            </>
          ):(
            <p className="text-red-700 font-medium">{result.error||'Invalid pass'}</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function QRScanner() {
  const { isRole } = useAuth();
  const [hostels, setHostels] = useState([]);
  const [search, setSearch] = useSearchParams();
  const student = isRole('student');
  const tab = student
    ? (search.get('mode') === 'meal' ? 'meal' : 'scan')
    : (search.get('mode') === 'leave' ? 'leave' : 'display');

  useEffect(()=>{ hostelAPI.list().then(r=>setHostels(r.data.data)).catch(()=>{}); },[]);

  const tabs = [
    ...(isRole('security_guard','warden','college_admin','super_admin') ? [{ id:'display', label:'Display gate QR' }] : []),
    ...(student ? [{ id:'scan', label:'Scan gate QR' }, { id:'meal', label:'Scan meal QR' }] : []),
    ...(isRole('security_guard','warden','college_admin','super_admin') ? [{ id:'leave', label:'Verify Leave Pass' }] : []),
  ];

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="QR scanner" subtitle={student ? 'Record gate or meal attendance' : 'Display a gate code or verify a student’s leave pass'} />
      <div className="flex gap-1.5 overflow-x-auto bg-white rounded-2xl p-1.5 border border-slate-100 flex-nowrap">
        {tabs.map(t=>(
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={()=>setSearch({ mode: t.id }, { replace: true })}
            className={`px-4 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-all flex-shrink-0 ${tab===t.id?'btn-selected':'text-gray-600 hover:bg-slate-50'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab==='display' && <DisplayQRView hostels={hostels}/>}
      {(tab==='scan' || tab==='meal') && <StudentScanView key={tab} meal={tab==='meal'} />}
      {tab==='leave'   && <LeavePassView/>}
    </div>
  );
}
