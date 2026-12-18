import React, { useState, useEffect } from 'react';
import { complaintAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Modal, Table, StatusBadge, FormField, Spinner, StatCard } from '../components/common/UI';
import { ProfileGateNotice, isProfileBlocked } from '../components/common/ProfileGate';
import { MessageSquareWarning, Plus, CheckCircle, Clock, Star } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

// Auto priority by category (Bug 3 fix - students don't see priority selector)
const AUTO_PRIORITY = {
  harassment: 'urgent', security: 'urgent',
  electrical: 'high', plumbing: 'high',
  maintenance: 'medium', food: 'medium',
  cleanliness: 'low', other: 'low',
};
const PRIORITY_COLORS = { urgent: 'bg-red-100 text-red-700', high: 'bg-orange-100 text-orange-700', medium: 'bg-yellow-100 text-yellow-700', low: 'bg-gray-100 text-gray-600' };

export default function Complaints() {
  const { user, isRole, profileCompletion } = useAuth();
  const blocked = isProfileBlocked(user, profileCompletion);
  const [complaints, setComplaints] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [showUpdate, setShowUpdate] = useState(null);
  const [showDetails, setShowDetails] = useState(null);
  const [showRate, setShowRate] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [form, setForm] = useState({ category: 'maintenance', title: '', description: '' });
  const [photos, setPhotos] = useState([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetch = () => {
    setLoading(true);
    complaintAPI.list(statusFilter ? { status: statusFilter } : {})
      .then(r => setComplaints(r.data.data))
      .catch(() => toast.error('Could not load complaints'))
      .finally(() => setLoading(false));
    if (isRole('warden', 'college_admin', 'super_admin', 'mess_admin')) {
      complaintAPI.stats().then(r => setStats(r.data.data)).catch(() => {});
    }
  };

  useEffect(() => { fetch(); }, [statusFilter]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (blocked) return toast.error(`Complete your profile (${profileCompletion.percentage}%) first`);
    setSaving(true);
    setErrorMsg('');
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    photos.forEach(photo => fd.append('images', photo));
    // No priority field — auto-assigned by backend
    try {
      await complaintAPI.create(fd);
      toast.success('Complaint raised successfully!');
      setShowAdd(false);
      setForm({ category: 'maintenance', title: '', description: '' });
      setPhotos([]);
      fetch();
    } catch (err) {
      // Bug 1 fix: show clear error message
      const msg = err.response?.data?.message || 'Failed to raise complaint';
      setErrorMsg(msg);
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const handleUpdate = async (status, resolution_note) => {
    try {
      await complaintAPI.update(showUpdate._id, { status, resolution_note });
      toast.success('Complaint updated!');
      setShowUpdate(null);
      fetch();
    } catch { toast.error('Failed'); }
  };

  const handleRate = async (rating) => {
    try {
      await complaintAPI.rate(showRate._id, { rating });
      toast.success('Thank you for your feedback!');
      setShowRate(null);
      fetch();
    } catch { toast.error('Failed'); }
  };

  const columns = [
    { key: 'student_id', label: 'Student', render: s => <div><p className="text-sm font-medium">{s?.user_id?.name}</p><p className="text-xs text-gray-400">{s?.reg_no}</p></div> },
    { key: 'title', label: 'Complaint', render: (v, row) => (
      <div>
        <p className="text-sm font-medium">{v}</p>
        <p className="text-xs text-gray-400 capitalize">{row.category}</p>
      </div>
    )},
    { key: 'priority', label: 'Priority', render: v => <span className={`badge ${PRIORITY_COLORS[v] || 'badge-gray'} capitalize`}>{v}</span> },
    { key: 'status', label: 'Status', render: v => <StatusBadge status={v} /> },
    { key: 'createdAt', label: 'Raised', render: v => <span className="text-xs text-gray-500">{format(new Date(v), 'dd MMM, HH:mm')}</span> },
    { key: '_id', label: '', render: (id, row) => (
      <div className="flex gap-1.5">
        <button onClick={() => setShowDetails(row)} className="btn-secondary py-1.5 text-xs">View</button>
        {isRole('warden', 'college_admin', 'super_admin', 'mess_admin', 'staff') && row.status !== 'closed' && (
          <button onClick={() => setShowUpdate(row)} className="btn-secondary py-1.5 text-xs">Update</button>
        )}
        {isRole('student') && row.status === 'resolved' && !row.rating && (
          <button onClick={() => setShowRate(row)} className="btn-primary py-1.5 text-xs"><Star size={11} /> Rate</button>
        )}
      </div>
    )},
  ];

  const resolvedCount = complaints.filter(c => c.status === 'resolved' || c.status === 'closed').length;
  const openCount = complaints.filter(c => c.status === 'open').length;

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Complaints" subtitle={`${openCount} open · ${resolvedCount} resolved`}
        actions={isRole('student') && (
          <button onClick={() => setShowAdd(true)} className="btn-primary"><Plus size={16} /> Raise Complaint</button>
        )} />

      {/* Stats for staff */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {stats.byStatus?.map(s => (
            <div key={s._id} className="card text-center">
              <p className="text-xl font-bold text-primary-600">{s.count}</p>
              <p className="text-xs text-gray-500 capitalize">{s._id?.replace('_',' ')}</p>
            </div>
          ))}
          <div className="card text-center">
            <p className="text-xl font-bold text-green-600">{stats.avgResolutionHours}h</p>
            <p className="text-xs text-gray-500">Avg resolution time</p>
          </div>
        </div>
      )}

      <div className="card flex gap-3 flex-wrap">
        <select className="input max-w-xs" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All Status</option>
          {['open','assigned','in_progress','resolved','closed'].map(s => <option key={s} value={s}>{s.replace('_',' ')}</option>)}
        </select>
      </div>

      <div className="card">
        <Table columns={isRole('student') ? columns.filter(c => c.key !== 'student_id') : columns} data={complaints} loading={loading} emptyText="No complaints" />
      </div>

      {/* Raise Complaint Modal */}
      <Modal open={showAdd} onClose={() => { setShowAdd(false); setErrorMsg(''); setPhotos([]); }} title="Raise a Complaint" size="md">
        <form onSubmit={handleAdd} className="space-y-4">
          <ProfileGateNotice action="complaints" />
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">{errorMsg}</div>
          )}
          <FormField label="Category" required>
            <select className="input" required value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
              {Object.keys(AUTO_PRIORITY).map(c => (
                <option key={c} value={c}>
                  {c.charAt(0).toUpperCase() + c.slice(1)} {AUTO_PRIORITY[c] === 'urgent' ? '🚨' : AUTO_PRIORITY[c] === 'high' ? '⚠️' : ''}
                </option>
              ))}
            </select>
          </FormField>
          <div className={`px-3 py-2 rounded-xl text-xs font-medium ${PRIORITY_COLORS[AUTO_PRIORITY[form.category]]}`}>
            Auto-assigned priority: <strong className="capitalize">{AUTO_PRIORITY[form.category]}</strong>
          </div>
          <FormField label="Title" required>
            <input className="input" required value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Brief summary of the issue" />
          </FormField>
          <FormField label="Description" required>
            <textarea className="input" rows={4} required value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Describe the issue in detail, including room/block/location..." />
          </FormField>
          <div>
            <label htmlFor="complaint-photos" className="label">Photos (optional)</label>
            <input id="complaint-photos" type="file" multiple accept="image/jpeg,image/png,image/gif"
              aria-describedby="complaint-photo-help" className="input"
              onChange={e => {
                const selected = Array.from(e.target.files);
                if (selected.length > 3) {
                  toast.error('Choose up to three photos');
                  e.target.value = '';
                  setPhotos([]);
                  return;
                }
                setPhotos(selected);
              }} />
            <p id="complaint-photo-help" className="mt-1 text-xs text-slate-600">
              Up to three JPG, PNG, or GIF files. Anyone with a photo link can open it.
            </p>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setShowAdd(false); setErrorMsg(''); setPhotos([]); }} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving || blocked} className="btn-primary">{saving ? <Spinner size="sm" /> : <MessageSquareWarning size={15} />} Submit</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!showDetails} onClose={() => setShowDetails(null)} title={showDetails?.title || 'Complaint'} size="md">
        {showDetails && (
          <div className="space-y-4">
            <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{showDetails.description}</p>
            {showDetails.resolution_note && <p className="text-sm text-slate-600">{showDetails.resolution_note}</p>}
            <div className="grid grid-cols-3 gap-2">
              {(showDetails.images || [])
                .filter(photo => /^uploads\/complaints\/(?:[a-f\d]{24}|general)\/[\w-]+\.(?:jpe?g|png|gif)$/i.test(photo))
                .map((photo, index) => (
                  <a key={photo} href={`/${photo}`} target="_blank" rel="noreferrer">
                    <img src={`/${photo}`} alt={`Complaint photo ${index + 1}`} className="aspect-square w-full rounded-lg object-cover" />
                  </a>
                ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Update Modal */}
      <Modal open={!!showUpdate} onClose={() => setShowUpdate(null)} title="Update Complaint" size="sm">
        {showUpdate && (
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 text-sm">
              <p className="font-semibold">{showUpdate.title}</p>
              <p className="text-gray-500 text-xs mt-1">{showUpdate.description}</p>
              <p className="text-xs text-gray-400 mt-1">Raised by {showUpdate.student_id?.user_id?.name}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {['assigned','in_progress','resolved','closed'].map(s => (
                <button key={s} onClick={() => handleUpdate(s)} className="btn-secondary justify-center capitalize text-xs py-2.5">{s.replace('_',' ')}</button>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Rate Modal */}
      <Modal open={!!showRate} onClose={() => setShowRate(null)} title="Rate Resolution" size="sm">
        {showRate && (
          <div className="text-center space-y-4">
            <p className="text-sm text-gray-600">How satisfied are you with how your complaint was resolved?</p>
            <div className="flex justify-center gap-3">
              {[1,2,3,4,5].map(n => (
                <button key={n} onClick={() => handleRate(n)}
                  className="w-12 h-12 rounded-xl bg-slate-50 hover:bg-primary-600 hover:text-white text-gray-700 text-xl font-bold transition-all">
                  {'⭐'.repeat(n).slice(0,1)}{n}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-400">1 = Poor  ·  5 = Excellent</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
