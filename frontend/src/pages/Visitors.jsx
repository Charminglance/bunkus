import React, { useState, useEffect } from 'react';
import { visitorAPI, studentAPI, visitorsExtraAPI } from '../api';
import { PageHeader, Modal, Table, FormField, Spinner } from '../components/common/UI';
import { UserCheck2, Plus, LogOut, Download } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { VISITOR_RELATIONS, withCurrent } from '../constants/options';

export default function Visitors() {
  const [visitors, setVisitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [showAdd, setShowAdd] = useState(false);
  const [students, setStudents] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ visiting_for_student_id:'', name:'', relation:'', phone:'', id_type:'aadhaar', id_number:'', purpose:'' });

  const fetch = () => {
    setLoading(true);
    visitorAPI.list({ date })
      .then(r => setVisitors(r.data.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, [date]);
  useEffect(() => { studentAPI.list({ limit: 500 }).then(r => setStudents(r.data.data)); }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await visitorAPI.create(form);
      toast.success('Visitor logged in!');
      setShowAdd(false);
      fetch();
    } catch { toast.error('Failed'); }
    finally { setSaving(false); }
  };

  const handleCheckout = async (id) => {
    try {
      await visitorAPI.checkout(id);
      toast.success('Visitor checked out');
      fetch();
    } catch { toast.error('Failed'); }
  };

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const active = visitors.filter(v => !v.time_out).length;

  const columns = [
    { key: 'name', label: 'Visitor', render: (v, row) => <div><p className="text-sm font-medium">{v}</p><p className="text-xs text-gray-400 capitalize">{row.relation} · {row.phone}</p></div> },
    { key: 'visiting_for_student_id', label: 'Visiting', render: s => <div><p className="text-sm">{s?.user_id?.name}</p><p className="text-xs text-gray-400">{s?.reg_no}</p></div> },
    { key: 'purpose', label: 'Purpose' },
    { key: 'id_type', label: 'ID', render: (v, row) => <div><p className="text-xs capitalize">{v?.replace('_',' ')}</p><p className="text-xs text-gray-400">{row.id_number}</p></div> },
    { key: 'time_in', label: 'In', render: v => <span className="badge badge-green">{format(new Date(v), 'HH:mm')}</span> },
    { key: 'time_out', label: 'Out', render: v => v ? <span className="badge badge-gray">{format(new Date(v), 'HH:mm')}</span> : <span className="badge badge-yellow">Inside</span> },
    { key: '_id', label: '', render: (id, row) => !row.time_out && (
      <button onClick={() => handleCheckout(id)} className="btn-secondary py-1.5 text-xs"><LogOut size={12} /> Checkout</button>
    )},
  ];

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Visitors" subtitle={`${active} currently inside`}
        actions={<button onClick={() => setShowAdd(true)} className="btn-primary"><Plus size={16} /> Log Visitor</button>} />

      <div className="card flex items-center gap-4">
        <input type="date" className="input max-w-xs" value={date} onChange={e => setDate(e.target.value)} />
        <div className="flex gap-3 text-sm">
          <span className="badge badge-yellow">{active} inside</span>
          <span className="badge badge-gray">{visitors.length - active} checked out</span>
        </div>
      </div>

      <div className="card">
        <Table columns={columns} data={visitors} loading={loading} emptyText="No visitors today" />
      </div>

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Log Visitor" size="md">
        <form onSubmit={handleAdd} className="space-y-4">
          <FormField label="Visiting Student" required>
            <select className="input" required value={form.visiting_for_student_id} onChange={e => set('visiting_for_student_id', e.target.value)}>
              <option value="">Select Student</option>
              {students.map(s => <option key={s._id} value={s._id}>{s.user_id?.name} ({s.reg_no})</option>)}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Visitor Name" required>
              <input className="input" required value={form.name} onChange={e => set('name', e.target.value)} placeholder="Full name" />
            </FormField>
            <FormField label="Relation">
              <select className="input" value={form.relation} onChange={e => set('relation', e.target.value)}>
                <option value="">Select Relation</option>
                {withCurrent(VISITOR_RELATIONS, form.relation).map(r => <option key={r} value={r} className="capitalize">{r.replace('_', ' ')}</option>)}
              </select>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Phone" required>
              <input className="input" required value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="9xxxxxxxxx" />
            </FormField>
            <FormField label="Purpose">
              <input className="input" value={form.purpose} onChange={e => set('purpose', e.target.value)} placeholder="Visit purpose" />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="ID Type">
              <select className="input" value={form.id_type} onChange={e => set('id_type', e.target.value)}>
                {['aadhaar','driving_license','voter_id','passport','other'].map(t => <option key={t} value={t} className="capitalize">{t.replace('_',' ')}</option>)}
              </select>
            </FormField>
            <FormField label="ID Number">
              <input className="input" value={form.id_number} onChange={e => set('id_number', e.target.value)} placeholder="ID number" />
            </FormField>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? <Spinner size="sm" /> : <UserCheck2 size={15} />} Log In</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
