import React, { useState, useEffect } from 'react';
import { announcementAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Modal, FormField, Spinner, StatusBadge } from '../components/common/UI';
import { Megaphone, Plus, Pin, Trash2, Edit, AlertCircle, ChefHat, Wrench, Calendar, IndianRupee } from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import toast from 'react-hot-toast';

const TYPE_META = {
  general:     { icon:'📢', color:'bg-blue-50 border-blue-200',   badge:'bg-blue-100 text-blue-700' },
  urgent:      { icon:'🚨', color:'bg-red-50 border-red-300',     badge:'bg-red-100 text-red-700' },
  mess:        { icon:'🍽️', color:'bg-amber-50 border-amber-200',  badge:'bg-amber-100 text-amber-700' },
  maintenance: { icon:'🔧', color:'bg-gray-50 border-gray-200',   badge:'bg-gray-100 text-gray-700' },
  holiday:     { icon:'🎉', color:'bg-green-50 border-green-200', badge:'bg-green-100 text-green-700' },
  event:       { icon:'📅', color:'bg-purple-50 border-purple-200',badge:'bg-purple-100 text-purple-700' },
  fees:        { icon:'💳', color:'bg-rose-50 border-rose-200',   badge:'bg-rose-100 text-rose-700' },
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
        toast.success('Announcement updated!');
      } else {
        await announcementAPI.create(form);
        toast.success('Announcement posted! Students notified.');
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
      <div className="flex gap-2 flex-wrap">
        {[['','All'],['urgent','🚨 Urgent'],['mess','🍽️ Mess'],['maintenance','🔧 Maintenance'],['holiday','🎉 Holiday'],['fees','💳 Fees'],['event','📅 Event']].map(([v,l])=>(
          <button key={v} onClick={()=>setTypeFilter(v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${typeFilter===v?'bg-primary-600 text-white':'bg-white text-gray-600 border border-gray-200 hover:border-primary-300'}`}>
            {l}
          </button>
        ))}
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <div className="space-y-3">
          {announcements.length === 0 && (
            <div className="card text-center py-12">
              <Megaphone size={36} className="mx-auto text-gray-200 mb-3"/>
              <p className="text-gray-400">No announcements</p>
            </div>
          )}
          {announcements.map(ann => {
            const meta = TYPE_META[ann.type] || TYPE_META.general;
            return (
              <div key={ann._id} className={`card border-2 ${meta.color} ${ann.pinned?'ring-2 ring-primary-300':''}`}>
                <div className="flex items-start gap-3">
                  <span className="text-2xl flex-shrink-0 mt-0.5">{meta.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      {ann.pinned && <Pin size={13} className="text-primary-500 fill-primary-500"/>}
                      <h3 className="font-semibold text-gray-900 text-sm">{ann.title}</h3>
                      <span className={`badge text-xs ${meta.badge} capitalize`}>{ann.type}</span>
                    </div>
                    <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line">{ann.body}</p>
                    <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
                      <span>— {ann.posted_by?.name}</span>
                      <span>{formatDistanceToNow(new Date(ann.createdAt), { addSuffix:true })}</span>
                      {ann.expires_at && <span>Expires: {format(new Date(ann.expires_at),'dd MMM yyyy')}</span>}
                    </div>
                  </div>
                  {isRole('warden','college_admin','super_admin','mess_admin') && (
                    <div className="flex gap-1.5 flex-shrink-0">
                      <button onClick={()=>openEdit(ann)} className="text-gray-400 hover:text-primary-600 p-1.5 rounded-lg hover:bg-purple-50 transition-colors"><Edit size={14}/></button>
                      <button onClick={()=>handleDelete(ann._id)} className="text-gray-400 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 transition-colors"><Trash2 size={14}/></button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={showAdd} onClose={()=>{ setShowAdd(false); setEditing(null); }} title={editing?'Edit Announcement':'Post Announcement'} size="md">
        <form onSubmit={handleSave} className="space-y-4">
          <FormField label="Type" required>
            <select className="input" value={form.type} onChange={e=>set('type',e.target.value)}>
              {Object.entries(TYPE_META).map(([k])=><option key={k} value={k} className="capitalize">{TYPE_META[k].icon} {k.charAt(0).toUpperCase()+k.slice(1)}</option>)}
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
