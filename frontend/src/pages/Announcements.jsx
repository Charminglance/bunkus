import React, { useState, useEffect } from 'react';
import { announcementAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Modal, FormField, Spinner, StatusBadge } from '../components/common/UI';
import { Megaphone, Plus, Pin, Trash2, Edit, AlertCircle, ChefHat, Wrench, Calendar, IndianRupee } from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import toast from 'react-hot-toast';

const TYPE_META = {
  general:     { color:'bg-blue-50 border-blue-200',   badge:'bg-blue-100 text-blue-700' },
  urgent:      { color:'bg-red-50 border-red-300',     badge:'bg-red-100 text-red-700' },
  mess:        { color:'bg-amber-50 border-amber-200',  badge:'bg-amber-100 text-amber-700' },
  maintenance: { color:'bg-gray-50 border-gray-200',   badge:'bg-gray-100 text-gray-700' },
  holiday:     { color:'bg-green-50 border-green-200', badge:'bg-green-100 text-green-700' },
  event:       { color:'bg-slate-50 border-slate-200',badge:'bg-slate-100 text-slate-700' },
  fees:        { color:'bg-rose-50 border-rose-200',   badge:'bg-rose-100 text-rose-700' },
};

export default function Announcements() {
  const { user, isRole, selectedCollegeId } = useAuth();
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading]  = useState(true);
  const [showAdd, setShowAdd]  = useState(false);
  const [editing, setEditing]  = useState(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [saving, setSaving]    = useState(false);
  const [form, setForm] = useState({
    title:'', body:'', type:'general', pinned:false, visible_to:['all'], expires_at:'', notify_students:true
  });

  const fetch = () => {
    setLoading(true);
    const params = {};
    if (typeFilter) params.type = typeFilter;
    if (selectedCollegeId) params.college_id = selectedCollegeId;
    announcementAPI.list(params)
      .then(r => setAnnouncements(r.data.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, [typeFilter, selectedCollegeId]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title || !form.body) return toast.error('Title and body required');
    setSaving(true);
    try {
      if (editing) {
        await announcementAPI.update(editing._id, form);
        toast.success('Announcement updated');
      } else {
        await announcementAPI.create(form);
        toast.success('Announcement posted');
      }
      setShowAdd(false); setEditing(null);
      setForm({ title:'', body:'', type:'general', pinned:false, visible_to:['all'], expires_at:'', notify_students:true });
      fetch();
    } catch(err) { toast.error(err.response?.data?.message||'Failed'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    try { await announcementAPI.delete(id); toast.success('Deleted'); fetch(); }
    catch { toast.error('Failed'); }
  };

  const openEdit = (ann) => {
    setEditing(ann);
    setForm({ title:ann.title, body:ann.body, type:ann.type, pinned:ann.pinned, visible_to:ann.visible_to, expires_at:ann.expires_at ? new Date(ann.expires_at).toISOString().split('T')[0] : '', notify_students:false });
    setShowAdd(true);
  };

  const set = (k,v) => setForm(f=>({...f,[k]:v}));

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Notice Board" subtitle="Hostel announcements for all"
        actions={isRole('warden','college_admin','super_admin','mess_admin') && (
          <button onClick={()=>{ setEditing(null); setShowAdd(true); }} className="btn-primary">
            <Plus size={16}/> Post Announcement
          </button>
        )} />

      {/* Type filter */}
      <div role="group" aria-label="Notice categories" className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
        {[['','All'],['urgent','Urgent'],['mess','Mess'],['maintenance','Maintenance'],['holiday','Holiday'],['fees','Fees'],['event','Event']].map(([v,l])=>(
          <button type="button" key={v} aria-pressed={typeFilter === v} onClick={()=>setTypeFilter(v)} className="workspace-filter">
            {l}
          </button>
        ))}
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <div className="space-y-3">
          {announcements.length === 0 && (
            <div className="card flex items-center gap-3 text-sm text-slate-600" role="status">
              <Megaphone size={20} className="shrink-0 text-blue-700" aria-hidden="true" />
              <p>{typeFilter ? 'No notices in this category.' : 'No notices posted yet.'}</p>
            </div>
          )}
          {announcements.map(ann => {
            const meta = TYPE_META[ann.type] || TYPE_META.general;
            return (
              <article key={ann._id} className={`card ${ann.pinned || ann.type === 'urgent' ? meta.color : ''}`}>
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      {ann.pinned && <span className="badge-blue"><Pin size={12} aria-hidden="true" /> Pinned</span>}
                      <span className={`badge text-xs ${meta.badge} capitalize`}>{ann.type}</span>
                    </div>
                    <h2 className="break-words text-lg font-semibold tracking-tight text-slate-950">{ann.title}</h2>
                    <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{ann.body}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      {ann.posted_by?.name && <span>Posted by {ann.posted_by.name}</span>}
                      <span>{formatDistanceToNow(new Date(ann.createdAt), { addSuffix:true })}</span>
                      {ann.expires_at && <span>Expires: {format(new Date(ann.expires_at),'dd MMM yyyy')}</span>}
                    </div>
                  </div>
                  {isRole('warden','college_admin','super_admin','mess_admin') && (
                    <div className="flex gap-1.5 flex-shrink-0">
                      <button type="button" aria-label="Edit notice" onClick={()=>openEdit(ann)} className="toolbar-control"><Edit size={15} aria-hidden="true" /></button>
                      <button type="button" aria-label="Delete notice" onClick={()=>handleDelete(ann._id)} className="toolbar-control"><Trash2 size={15} aria-hidden="true" /></button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal open={showAdd} onClose={()=>{ setShowAdd(false); setEditing(null); }} title={editing?'Edit Announcement':'Post Announcement'} size="md">
        <form onSubmit={handleSave} className="space-y-4">
          <FormField label="Type" required>
            <select className="input" value={form.type} onChange={e=>set('type',e.target.value)}>
              {Object.keys(TYPE_META).map(k=><option key={k} value={k} className="capitalize">{k.charAt(0).toUpperCase()+k.slice(1)}</option>)}
            </select>
          </FormField>
          <FormField label="Title" required>
            <input className="input" required value={form.title} onChange={e=>set('title',e.target.value)} placeholder="Brief announcement title"/>
          </FormField>
          <FormField label="Message" required>
            <textarea className="input" rows={5} required value={form.body} onChange={e=>set('body',e.target.value)} placeholder="Full announcement text..."/>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Expires On (optional)">
              <input className="input" type="date" value={form.expires_at} onChange={e=>set('expires_at',e.target.value)}/>
            </FormField>
            <FormField label="Options">
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.pinned} onChange={e=>set('pinned',e.target.checked)} className="rounded"/>
                  <span className="text-sm text-gray-700">Pin to top</span>
                </label>
                {!editing && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.notify_students} onChange={e=>set('notify_students',e.target.checked)} className="rounded"/>
                    <span className="text-sm text-gray-700">Notify all students</span>
                  </label>
                )}
              </div>
            </FormField>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={()=>{ setShowAdd(false); setEditing(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<Megaphone size={15}/>} {editing?'Update':'Post'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
