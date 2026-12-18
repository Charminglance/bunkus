import React, { useState, useEffect } from 'react';
import { leaveAPI, attendanceAPI, leaveExtraAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Modal, Table, StatusBadge, FormField, Spinner } from '../components/common/UI';
import { ProfileGateNotice, useProfileGate } from '../components/common/ProfileGate';
import { PlaneTakeoff, Plus, Check, X, QrCode, Scan } from 'lucide-react';
import { format, differenceInHours } from 'date-fns';
import toast from 'react-hot-toast';

function ReviewForm({ leave, onReview }) {
  const [rejReason, setRejReason] = useState('');
  return (
    <div className="space-y-4">
      <div className="bg-slate-50 rounded-xl p-4 space-y-1.5 text-sm">
        <p className="font-semibold">{leave.student_id?.user_id?.name} ({leave.student_id?.reg_no})</p>
        <p className="capitalize"><strong>Type:</strong> {leave.leave_type?.replace('_',' ')}</p>
        <p><strong>Reason:</strong> {leave.reason}</p>
        <p><strong>From:</strong> {format(new Date(leave.start_datetime),'dd MMM yyyy, HH:mm')}</p>
        <p><strong>To:</strong> {format(new Date(leave.end_datetime),'dd MMM yyyy, HH:mm')}</p>
        {leave.destination && <p><strong>Destination:</strong> {leave.destination}</p>}
        {leave.contact_at_destination && <p><strong>Contact:</strong> {leave.contact_at_destination}</p>}
      </div>
      <div className="bg-amber-50 rounded-xl px-3 py-2 text-xs text-amber-700">Approval auto-generates QR pass + opts out meals + marks attendance as on-leave.</div>
      <FormField label="Rejection Reason (if rejecting)">
        <input className="input" value={rejReason} onChange={e=>setRejReason(e.target.value)} placeholder="Optional..." />
      </FormField>
      <div className="flex gap-3">
        <button onClick={()=>onReview('rejected',rejReason)} className="btn-danger flex-1 justify-center"><X size={15}/> Reject</button>
        <button onClick={()=>onReview('approved','')} className="btn-primary flex-1 justify-center"><Check size={15}/> Approve & Generate Pass</button>
      </div>
    </div>
  );
}

function PassVerifier({ onResult }) {
  const [input,setInput] = useState(''); const [loading,setLoading] = useState(false);
  const verify = async e => { e.preventDefault(); if(!input.trim()) return; setLoading(true);
    try { const r = await attendanceAPI.scanLeavePass({ qr_payload: input.trim() }); onResult(r.data); }
    catch(err) { onResult({ valid:false, error: err.response?.data?.message||'Invalid' }); }
    finally { setLoading(false); } };
  return <form onSubmit={verify} className="space-y-3">
    <p className="text-xs text-gray-500">Paste the student leave pass QR token:</p>
    <textarea className="input" rows={3} placeholder="Paste QR token here..." value={input} onChange={e=>setInput(e.target.value)} />
    <button type="submit" disabled={loading} className="btn-primary w-full justify-center">{loading?<Spinner size="sm"/>:<Scan size={15}/>} Verify</button>
  </form>;
}

export default function Leave() {
  const { user, isRole } = useAuth();
  const [leaves,setLeaves]   = useState([]);
  const [loading,setLoading] = useState(true);
  const [statusFilter,setStatusFilter] = useState('');
  const [showApply,setShowApply]   = useState(false);
  const [showReview,setShowReview] = useState(null);
  const [showQR,setShowQR]         = useState(null);
  const [showScan,setShowScan]     = useState(false);
  const [scanResult,setScanResult] = useState(null);
  const [saving,setSaving] = useState(false);
  const { blocked, canProceed, handleProfileError } = useProfileGate(() => setShowApply(false));
  const [form,setForm] = useState({ leave_type:'home', reason:'', destination:'', contact_at_destination:'', start_datetime:'', end_datetime:'' });

  const fetch = () => { setLoading(true); leaveAPI.list(statusFilter?{status:statusFilter}:{}).then(r=>setLeaves(r.data.data)).finally(()=>setLoading(false)); };
  useEffect(()=>{ fetch(); },[statusFilter]);

  const handleApply = async e => {
    e.preventDefault();
    if (!canProceed()) return;
    if(!form.start_datetime||!form.end_datetime) return toast.error('Select dates');
    setSaving(true);
    try { await leaveAPI.apply(form); toast.success('Leave submitted'); setShowApply(false); setForm({leave_type:'home',reason:'',destination:'',contact_at_destination:'',start_datetime:'',end_datetime:''}); fetch(); }
    catch(err){ if (!handleProfileError(err)) toast.error(err.response?.data?.message||'Failed'); } finally { setSaving(false); }
  };

  const handleReview = async (status,rejection_reason) => {
    try { await leaveAPI.review(showReview._id,{status,rejection_reason}); toast.success(status==='approved'?'Leave approved. QR pass ready.':'Leave rejected'); setShowReview(null); fetch(); }
    catch { toast.error('Failed'); }
  };

  const handleReturn = async leave => {
    try { const r = await leaveAPI.return(leave._id,{}); r.data.late ? toast.error(`Return was ${r.data.late_by_minutes} minutes late. A fine was applied.`) : toast.success('On-time return recorded'); fetch(); }
    catch { toast.error('Failed'); }
  };

  const set = (k,v) => setForm(f=>({...f,[k]:v}));
  const getDur = (s,e) => { const h=differenceInHours(new Date(e),new Date(s)); return h<24?`${h}h`:`${Math.floor(h/24)}d`; };

  const statBg = { pending:'border-l-yellow-400', approved:'border-l-green-400', rejected:'border-l-red-400', departed:'border-l-blue-400', returned:'border-l-gray-300' };

  const staffCols = [
    { key:'student_id',label:'Student',render:s=><div><p className="text-sm font-semibold">{s?.user_id?.name}</p><p className="text-xs text-gray-400">{s?.reg_no}</p></div> },
    { key:'leave_type',label:'Type',render:v=><span className="badge badge-blue capitalize">{v?.replace('_',' ')}</span> },
    { key:'reason',label:'Reason',render:v=><p className="text-xs text-gray-600 max-w-[120px] truncate">{v}</p> },
    { key:'start_datetime',label:'Period',render:(v,row)=><div><p className="text-xs font-medium">{format(new Date(v),'dd MMM HH:mm')} →</p><p className="text-xs text-gray-400">{format(new Date(row.end_datetime),'dd MMM HH:mm')}</p><span className="badge badge-gray mt-0.5">{getDur(v,row.end_datetime)}</span></div> },
    { key:'status',label:'Status',render:(v,row)=><div className="space-y-1"><StatusBadge status={v}/>{row.late_return&&<span className="badge badge-red text-xs">Late {row.late_by_minutes}m</span>}</div> },
    { key:'_id',label:'Actions',render:(id,row)=><div className="flex gap-1.5 flex-wrap">
      {isRole('warden','college_admin','super_admin')&&row.status==='pending'&&<button onClick={()=>setShowReview(row)} className="btn-primary py-1.5 text-xs">Review</button>}
      {isRole('security_guard','warden','college_admin','super_admin')&&row.status==='approved'&&<button onClick={async()=>{ try{ await leaveExtraAPI.depart(row._id); toast.success('Departure marked'); fetch(); }catch(err){toast.error(err.response?.data?.message||'Failed');} }} className="btn-secondary py-1.5 text-xs">Record departure</button>}
      {isRole('security_guard','warden','college_admin','super_admin')&&row.status==='departed'&&<button onClick={()=>handleReturn(row)} className="btn-primary py-1.5 text-xs"><Check size={11}/> Return</button>}
      {row.leave_pass_qr&&<button onClick={()=>setShowQR(row)} className="btn-secondary py-1.5 text-xs"><QrCode size={11}/> Pass</button>}
    </div> },
  ];

  const p=leaves.filter(l=>l.status==='pending').length, a=leaves.filter(l=>l.status==='approved').length, late=leaves.filter(l=>l.late_return).length;

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Leave Management" subtitle={isRole('student')?'Apply & track your leaves':`${p} pending · ${a} approved`}
        actions={<div className="flex gap-2">
          {isRole('student')&&<button onClick={() => { if (canProceed()) setShowApply(true); }} className="btn-primary"><Plus size={16}/> Apply Leave</button>}
          {isRole('security_guard','warden','college_admin','super_admin')&&<button onClick={()=>{setShowScan(true);setScanResult(null);}} className="btn-secondary"><Scan size={15}/> Verify Pass</button>}
        </div>} />

      {!isRole('student')&&(
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[{l:'Pending',v:p,c:'bg-yellow-50 text-yellow-700'},{l:'Approved',v:a,c:'bg-green-50 text-green-700'},{l:'Departed',v:leaves.filter(l=>l.status==='departed').length,c:'bg-blue-50 text-blue-700'},{l:'Late Returns',v:late,c:'bg-red-50 text-red-700'}].map(s=>(
            <div key={s.l} className={`card text-center ${s.c} rounded-2xl`}><p className="text-2xl font-bold">{s.v}</p><p className="text-xs font-medium mt-0.5">{s.l}</p></div>
          ))}
        </div>
      )}

      <div className="card flex gap-3">
        <select className="input max-w-xs" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>
          <option value="">All Status</option>
          {['pending','approved','rejected','departed','returned'].map(s=><option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {isRole('student') ? (
        <div className="space-y-3">
          {loading?<div className="flex justify-center py-10"><Spinner/></div>:leaves.length===0
            ?<div className="card text-center py-12 text-gray-400"><PlaneTakeoff size={32} className="mx-auto mb-3 text-gray-200"/><p>No leave requests yet</p></div>
            :leaves.map(l=>(
              <div key={l._id} className={`card border-l-4 ${statBg[l.status]||''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="badge badge-blue capitalize text-xs">{l.leave_type?.replace('_',' ')}</span>
                      <StatusBadge status={l.status}/>
                      {l.late_return&&<span className="badge badge-red text-xs">Late {l.late_by_minutes}m</span>}
                    </div>
                    <p className="text-sm text-gray-600 mb-2">{l.reason}</p>
                    <div className="flex flex-wrap gap-3 text-xs text-gray-400">
                      <span>{format(new Date(l.start_datetime),'dd MMM HH:mm')} to {format(new Date(l.end_datetime),'dd MMM HH:mm')}</span>
                      {l.destination&&<span>{l.destination}</span>}
                    </div>
                    {l.status==='rejected'&&l.rejection_reason&&<p className="text-xs text-red-600 mt-2 bg-red-50 rounded-lg px-2 py-1">Rejected: {l.rejection_reason}</p>}
                    {l.status==='approved'&&<p className="text-xs text-green-600 mt-2">Approved. Your QR pass is ready.</p>}
                  </div>
                  {l.leave_pass_qr&&<button onClick={()=>setShowQR(l)} className="btn-primary py-1.5 text-xs flex-shrink-0"><QrCode size={12}/> View Pass</button>}
                </div>
              </div>
            ))
          }
        </div>
      ) : (
        <div className="card"><Table columns={staffCols} data={leaves} loading={loading} emptyText="No leave requests"/></div>
      )}

      {/* Apply */}
      <Modal open={showApply} onClose={()=>setShowApply(false)} title="Apply for Leave" size="md">
        <form onSubmit={handleApply} noValidate={blocked} className="space-y-4">
          <ProfileGateNotice action="leave requests" />
          <FormField label="Leave Type" required>
            <select className="input" required value={form.leave_type} onChange={e=>set('leave_type',e.target.value)}>
              {[['home','Home Visit'],['medical','Medical'],['emergency','Emergency'],['outing','Outing'],['festival','Festival']].map(([v,l])=><option key={v} value={v}>{l}</option>)}
            </select>
          </FormField>
          <FormField label="Reason" required><textarea className="input" rows={3} required value={form.reason} onChange={e=>set('reason',e.target.value)} placeholder="Brief reason..."/></FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Destination"><input className="input" value={form.destination} onChange={e=>set('destination',e.target.value)} placeholder="Place/city"/></FormField>
            <FormField label="Contact there"><input className="input" value={form.contact_at_destination} onChange={e=>set('contact_at_destination',e.target.value)} placeholder="Phone number"/></FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Leave from" required><input type="datetime-local" className="input" required value={form.start_datetime} onChange={e=>set('start_datetime',e.target.value)}/></FormField>
            <FormField label="Return by" required><input type="datetime-local" className="input" required value={form.end_datetime} onChange={e=>set('end_datetime',e.target.value)}/></FormField>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs text-amber-800">
            <p className="font-semibold mb-1">After approval</p>
            <p>Once approved, your QR pass will be available. Meals will be cancelled and attendance will show you are on leave. Late returns incur a fine of ₹50 per hour.</p>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={()=>setShowApply(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<PlaneTakeoff size={15}/>} Submit</button>
          </div>
        </form>
      </Modal>

      {/* Review */}
      <Modal open={!!showReview} onClose={()=>setShowReview(null)} title="Review Leave Request" size="sm">
        {showReview&&<ReviewForm leave={showReview} onReview={handleReview}/>}
      </Modal>

      {/* Leave Pass QR */}
      <Modal open={!!showQR} onClose={()=>setShowQR(null)} title="Leave Pass QR" size="sm">
        {showQR&&(
          <div className="text-center space-y-4">
            <div className="inline-block p-3 bg-white rounded-2xl shadow border-4 border-green-200">
              <img src={showQR.leave_pass_qr} alt="Leave Pass" className="w-52 h-52"/>
            </div>
            <div className="space-y-0.5 text-sm">
              <p className="font-bold">{showQR.student_id?.user_id?.name||'Student'}</p>
              <p className="capitalize text-gray-500">{showQR.leave_type?.replace('_',' ')} Leave</p>
              <p className="text-xs text-gray-400">{format(new Date(showQR.start_datetime),'dd MMM yyyy HH:mm')} to {format(new Date(showQR.end_datetime),'dd MMM yyyy HH:mm')}</p>
              {showQR.destination&&<p className="text-xs text-gray-500">{showQR.destination}</p>}
            </div>
            <div className="bg-green-50 rounded-xl px-3 py-2 text-xs text-green-700">Show this pass to security when you leave and return.</div>
            <a href={showQR.leave_pass_qr} download={`leave_pass.png`} className="btn-secondary mx-auto">Download Pass</a>
          </div>
        )}
      </Modal>

      {/* Verify Pass */}
      <Modal open={showScan} onClose={()=>{setShowScan(false);setScanResult(null);}} title="Verify Leave Pass" size="sm">
        <PassVerifier onResult={setScanResult}/>
        {scanResult&&(
          <div className={`mt-4 p-4 rounded-xl border-2 ${scanResult.valid?'bg-green-50 border-green-300':'bg-red-50 border-red-300'}`}>
            {scanResult.data?(
              <>
                <p className="font-bold text-lg">{scanResult.data.student?.name}</p>
                <p className="text-sm text-gray-500 mb-2">{scanResult.data.student?.reg_no}</p>
                <div className="space-y-1 text-sm">
                  <p className="capitalize"><strong>Type:</strong> {scanResult.data.leave?.type?.replace('_',' ')}</p>
                  <p><strong>Valid:</strong> {scanResult.data.leave?.from&&format(new Date(scanResult.data.leave.from),'dd MMM HH:mm')} to {scanResult.data.leave?.to&&format(new Date(scanResult.data.leave.to),'dd MMM HH:mm')}</p>
                  {scanResult.data.leave?.destination&&<p><strong>Destination:</strong> {scanResult.data.leave.destination}</p>}
                </div>
                <div className={`mt-3 px-3 py-2 rounded-xl text-sm font-bold ${scanResult.valid?'bg-green-200 text-green-900':'bg-red-200 text-red-900'}`}>{scanResult.data.validity}</div>
              </>
            ):<p className="text-red-700 font-medium">{scanResult.error||'Invalid pass'}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
