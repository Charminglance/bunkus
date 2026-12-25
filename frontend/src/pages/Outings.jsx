import React, { useState, useEffect } from 'react';
import { outingAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Modal, Table, StatusBadge, FormField, Spinner } from '../components/common/UI';
import { ProfileGateNotice, useProfileGate } from '../components/common/ProfileGate';
import { MapPin, Plus, Check, X, Navigation, Clock, CheckCircle, LogIn, LogOut } from 'lucide-react';
import { format, differenceInMinutes } from 'date-fns';
import toast from 'react-hot-toast';

const DESTINATION_TYPES = [
  { value:'library',        label:'Library' },
  { value:'medical',        label:'Medical Room' },
  { value:'college_office', label:'College Office' },
  { value:'sports',         label:'Sports Ground' },
  { value:'lab',            label:'Laboratory' },
  { value:'other',          label:'Other' },
];

const STATUS_COLOR = {
  pending:'bg-yellow-100 text-yellow-700', approved:'bg-green-100 text-green-700',
  rejected:'bg-red-100 text-red-700',      out:'bg-blue-100 text-blue-700',
  returned:'bg-gray-100 text-gray-600',    overdue:'bg-red-100 text-red-700',
};

export default function Outings() {
  const { user, isRole } = useAuth();
  const isStudent = user.user_type === 'student';
  const [outings, setOutings]   = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [showAdd, setShowAdd]   = useState(false);
  const [showReview, setShowReview] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter]     = useState(new Date().toISOString().split('T')[0]);
  const [saving, setSaving]   = useState(false);
  const { blocked, canProceed, handleProfileError } = useProfileGate(() => setShowAdd(false));
  const [form, setForm] = useState({
    purpose:'', destination:'', destination_type:'library',
    expected_out:'', expected_return:'', assigned_staff_id:''
  });

  const fetchAll = () => {
    setLoading(true);
    const params = {};
    if (statusFilter) params.status = statusFilter;
    if (!isRole('student')) params.date = dateFilter;
    outingAPI.list(params)
      .then(r => setOutings(r.data.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchAll(); }, [statusFilter, dateFilter]);
  useEffect(() => {
    if (isStudent && showAdd) {
      outingAPI.staffList().then(r => setStaffList(r.data.data))
        .catch(() => toast.error('The staff directory could not load. You can still submit without an assigned staff member.'));
    }
  }, [isStudent, showAdd]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canProceed()) return;
    setSaving(true);
    try {
      await outingAPI.create(form);
      toast.success('Outing request submitted');
      setShowAdd(false);
      setForm({ purpose:'', destination:'', destination_type:'library', expected_out:'', expected_return:'', assigned_staff_id:'' });
      fetchAll();
    } catch (err) { if (!handleProfileError(err)) toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleReview = async (status) => {
    try {
      await outingAPI.review(showReview._id, { status });
      toast.success(`Outing ${status}`);
      setShowReview(null);
      fetchAll();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };

  const handleAction = async (action, id) => {
    try {
      if (action === 'gate-out')     await outingAPI.gateOut(id);
      if (action === 'return')       await outingAPI.return(id);
      if (action === 'staff-arrive') await outingAPI.staffArrive(id, {});
      if (action === 'staff-depart') await outingAPI.staffDepart(id, {});
      toast.success('Updated');
      fetchAll();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const pendingCount = outings.filter(o => o.status === 'pending').length;
  const outCount     = outings.filter(o => o.status === 'out').length;

  const columns = [
    { key:'student_id', label:'Student', render: s => (
      <div><p className="text-sm font-medium">{s?.user_id?.name}</p><p className="text-xs text-gray-400">{s?.reg_no}</p></div>
    )},
    { key:'destination', label:'Destination', render:(v,row)=>(
      <div>
        <p className="text-sm font-medium">{v}</p>
        <p className="text-xs text-gray-400 capitalize">{row.destination_type?.replace('_',' ')}</p>
      </div>
    )},
    { key:'purpose', label:'Purpose', render: v => <p className="text-xs text-gray-600 max-w-[120px] truncate">{v}</p> },
    { key:'expected_out', label:'Time', render:(v,row)=>(
      <div>
        <p className="text-xs font-medium">{format(new Date(v),'HH:mm')} to {format(new Date(row.expected_return),'HH:mm')}</p>
        {row.is_late && <span className="badge badge-red text-xs">Late {row.late_by_minutes}m</span>}
      </div>
    )},
    { key:'status', label:'Status', render: v => <span className={`badge ${STATUS_COLOR[v]||'badge-gray'} capitalize`}>{v}</span> },
    { key:'_id', label:'Actions', render:(id,row)=>(
      <div className="flex gap-1.5 flex-wrap">
        {isRole('warden','security_guard','college_admin','super_admin') && row.status==='pending' && (
          <button onClick={()=>setShowReview(row)} className="btn-primary py-1.5 text-xs">Review</button>
        )}
        {isRole('security_guard','warden','college_admin','super_admin') && row.status==='approved' && (
          <button onClick={()=>handleAction('gate-out',id)} className="btn-secondary py-1.5 text-xs"><LogOut size={11}/> Out</button>
        )}
        {isRole('staff','warden','college_admin','super_admin') && row.status==='out' && !row.staff_arrival_time && (
          <button onClick={()=>handleAction('staff-arrive',id)} className="btn-secondary py-1.5 text-xs"><MapPin size={11}/> Arrived</button>
        )}
        {isRole('staff','warden','college_admin','super_admin') && row.status==='out' && row.staff_arrival_time && !row.staff_departure_time && (
          <button onClick={()=>handleAction('staff-depart',id)} className="btn-secondary py-1.5 text-xs"><Navigation size={11}/> Left</button>
        )}
        {isRole('security_guard','warden','college_admin','super_admin') && row.status==='out' && (
          <button onClick={()=>handleAction('return',id)} className="btn-primary py-1.5 text-xs"><LogIn size={11}/> Return</button>
        )}
      </div>
    )},
  ];

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Outings" subtitle={`${pendingCount} pending · ${outCount} currently out`}
        actions={isRole('student') && <button onClick={() => { if (canProceed()) setShowAdd(true); }} className="btn-primary"><Plus size={16}/> Request Outing</button>} />

      {/* Summary for staff */}
      {!isRole('student') && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label:'Pending Approval', val:outings.filter(o=>o.status==='pending').length, color:'text-amber-900 bg-yellow-50' },
            { label:'Currently Out',    val:outings.filter(o=>o.status==='out').length,     color:'text-blue-600 bg-blue-50' },
            { label:'Returned Today',   val:outings.filter(o=>o.status==='returned').length, color:'text-green-600 bg-green-50' },
            { label:'Late Returns',     val:outings.filter(o=>o.is_late).length,            color:'text-red-600 bg-red-50' },
          ].map(s=>(
            <div key={s.label} className={`card text-center ${s.color}`}>
              <p className="text-2xl font-bold">{s.val}</p>
              <p className="text-xs font-medium mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="card flex gap-3 flex-wrap">
        {!isRole('student','staff') && <input type="date" className="input max-w-xs" value={dateFilter} onChange={e=>setDateFilter(e.target.value)} />}
        <select className="input max-w-xs" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>
          <option value="">All Status</option>
          {['pending','approved','rejected','out','returned','overdue'].map(s=><option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="card">
        <Table columns={isRole('student') ? columns.filter(c=>c.key!=='student_id') : columns} data={outings} loading={loading} emptyText="No outings" />
      </div>

      {/* Student: Request Outing */}
      <Modal open={showAdd} onClose={()=>setShowAdd(false)} title="Request Outing" size="md">
        <form onSubmit={handleSubmit} noValidate={blocked} className="space-y-4">
          <ProfileGateNotice action="outing requests" />
          <div className="bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 text-xs text-blue-700">
            Wait for approval from the warden or security before leaving. Staff at your destination will record your arrival.
          </div>
          <FormField label="Destination Type" required>
            <select className="input" required value={form.destination_type} onChange={e=>set('destination_type',e.target.value)}>
              {DESTINATION_TYPES.map(d=><option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </FormField>
          <FormField label="Destination Name" required>
            <input className="input" required value={form.destination} onChange={e=>set('destination',e.target.value)} placeholder="e.g. Central Library, Building C" />
          </FormField>
          <FormField label="Purpose" required>
            <input className="input" required value={form.purpose} onChange={e=>set('purpose',e.target.value)} placeholder="e.g. Book borrowing, Assignment research..." />
          </FormField>
          {staffList.length > 0 && (
            <FormField label="Notify Staff at Destination">
              <select className="input" value={form.assigned_staff_id} onChange={e=>set('assigned_staff_id',e.target.value)}>
                <option value="">Select staff (optional)</option>
                {staffList.map(s=><option key={s._id} value={s.user_id?._id||s._id}>{s.user_id?.name} ({s.location})</option>)}
              </select>
            </FormField>
          )}
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Expected Out" required>
              <input type="datetime-local" className="input" required value={form.expected_out} onChange={e=>set('expected_out',e.target.value)} />
            </FormField>
            <FormField label="Expected Return" required>
              <input type="datetime-local" className="input" required value={form.expected_return} onChange={e=>set('expected_return',e.target.value)} />
            </FormField>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={()=>setShowAdd(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<MapPin size={15}/>} Submit Request</button>
          </div>
        </form>
      </Modal>

      {/* Review Modal */}
      <Modal open={!!showReview} onClose={()=>setShowReview(null)} title="Review Outing Request" size="sm">
        {showReview && (
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 space-y-1.5 text-sm">
              <p className="font-semibold">{showReview.student_id?.user_id?.name} ({showReview.student_id?.reg_no})</p>
              <p><strong>Destination:</strong> {showReview.destination}</p>
              <p><strong>Purpose:</strong> {showReview.purpose}</p>
              <p><strong>Out:</strong> {format(new Date(showReview.expected_out),'dd MMM HH:mm')}</p>
              <p><strong>Return by:</strong> {format(new Date(showReview.expected_return),'dd MMM HH:mm')}</p>
              <p><strong>Duration:</strong> {differenceInMinutes(new Date(showReview.expected_return), new Date(showReview.expected_out))} minutes</p>
            </div>
            <div className="flex gap-3">
              <button onClick={()=>handleReview('rejected')} className="btn-danger flex-1 justify-center"><X size={15}/> Reject</button>
              <button onClick={()=>handleReview('approved')} className="btn-primary flex-1 justify-center"><Check size={15}/> Approve</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
