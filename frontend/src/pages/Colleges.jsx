import React, { useState, useEffect, useId } from 'react';
import { collegeAPI, campusAPI, hostelAPI } from '../api';
import { collegeUsersAPI } from '../api';
import { PageHeader, Modal, Table, StatusBadge, FormField, Spinner } from '../components/common/UI';
import {
  Building2, Plus, Search, Edit, ToggleLeft, ToggleRight,
  Users, MapPin, BedDouble, Settings, ChevronRight, X, Check, Eye, ArrowLeft
} from 'lucide-react';
import toast from 'react-hot-toast';

const TABS = ['Overview', 'Campuses', 'Hostels', 'Staff', 'Settings'];
const GENDERS = ['female','male','co-ed'];

function CollegeSubdomainField({ value, onChange, domain }) {
  const previewId = useId();
  return (
    <div>
      <FormField label="College subdomain" required>
        <input className="input" required maxLength={63} autoCapitalize="none" spellCheck={false}
          aria-describedby={previewId} value={value} onChange={e => onChange(e.target.value.toLowerCase())}
          placeholder="mes" pattern="[a-z0-9](?:[a-z0-9\x2d]{0,61}[a-z0-9])?" />
      </FormField>
      <p id={previewId} className="mt-1 break-all text-xs text-slate-600">
        {value || 'mes'}.{domain}
      </p>
    </div>
  );
}

function collegePortalUrl(subdomain, domain) {
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(subdomain || '')) return null;
  const origin = domain === 'localhost'
    ? `http://${subdomain}.localhost${window.location.port ? ':' + window.location.port : ''}`
    : `https://${subdomain}.${domain}`;
  return origin + '/login';
}

export default function Colleges() {
  const [colleges,  setColleges]  = useState([]);
  const [portalDomain, setPortalDomain] = useState('bunkus.app');
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState('');
  const [selected,  setSelected]  = useState(null);
  const [tab,       setTab]       = useState('Overview');
  const [campuses,  setCampuses]  = useState([]);
  const [hostels,   setHostels]   = useState([]);
  const [users,     setUsers]     = useState([]);
  const [saving,    setSaving]    = useState(false);

  // Modals
  const [showAddCollege,  setShowAddCollege]  = useState(false);
  const [showEditCollege, setShowEditCollege] = useState(false);
  const [showAddCampus,   setShowAddCampus]   = useState(false);
  const [showAddHostel,   setShowAddHostel]   = useState(false);
  const [showAddUser,     setShowAddUser]     = useState(false);
  const [editHostel,      setEditHostel]      = useState(null);
  const [editCampus,      setEditCampus]      = useState(null);

  const [collegeForm, setCollegeForm] = useState({ name:'', subdomain:'', address:'', phone:'', email:'', adminName:'', adminEmail:'', adminPassword:'' });
  const [campusForm,  setCampusForm]  = useState({ name:'', address:'' });
  const [hostelForm,  setHostelForm]  = useState({ name:'', gender:'female', total_capacity:'', campus_id:'' });
  const [userForm,    setUserForm]    = useState({ name:'', email:'', password:'', phone:'', user_type:'warden', designation:'', department:'', location:'', location_type:'other' });

  const fetchColleges = () => {
    setLoading(true);
    collegeAPI.list().then(({ data }) => {
      setColleges(data.data);
      setPortalDomain(data.portal_base_domain || 'bunkus.app');
    }).finally(() => setLoading(false));
  };

  useEffect(() => { fetchColleges(); }, []);

  const openCollege = async (col) => {
    setSelected(col);
    setTab('Overview');
    const [c, h, u] = await Promise.all([
      campusAPI.list({ college_id: col._id }),
      hostelAPI.list(),
      collegeUsersAPI.listUsers(col._id).catch(() => ({ data: { data: [] } })),
    ]);
    setCampuses(c.data.data);
    setHostels(h.data.data.filter(ho => ho.college_id?.toString() === col._id?.toString()));
    setUsers(u.data.data || []);
  };

  const refreshSelected = () => { if (selected) openCollege(selected); };

  const handleAddCollege = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await collegeAPI.create(collegeForm);
      toast.success('College created');
      setShowAddCollege(false);
      setCollegeForm({ name:'', subdomain:'', address:'', phone:'', email:'', adminName:'', adminEmail:'', adminPassword:'' });
      fetchColleges();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleEditCollege = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const res = await collegeAPI.update(selected._id, collegeForm);
      toast.success('College updated');
      setShowEditCollege(false);
      setSelected(res.data.data);
      fetchColleges();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const openEditCollege = () => {
    setCollegeForm({
      name: selected.name, subdomain: selected.subdomain, address: selected.address,
      phone: selected.phone, email: selected.email,
      adminName:'', adminEmail:'', adminPassword:''
    });
    setShowEditCollege(true);
  };

  const handleAddCampus = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await campusAPI.create({ ...campusForm, college_id: selected._id });
      toast.success('Campus added');
      setShowAddCampus(false); setCampusForm({ name:'', address:'' }); refreshSelected();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleEditCampus = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await campusAPI.update(editCampus._id, campusForm);
      toast.success('Campus updated'); setEditCampus(null); refreshSelected();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleAddHostel = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await hostelAPI.create({ ...hostelForm, college_id: selected._id });
      toast.success('Hostel added');
      setShowAddHostel(false); setHostelForm({ name:'', gender:'female', total_capacity:'', campus_id:'' }); refreshSelected();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleEditHostel = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await hostelAPI.update(editHostel._id, hostelForm);
      toast.success('Hostel updated'); setEditHostel(null); refreshSelected();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleAddUser = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await collegeUsersAPI.createUser(selected._id, userForm);
      toast.success('User created');
      setShowAddUser(false); setUserForm({ name:'', email:'', password:'', phone:'', user_type:'warden', designation:'', department:'', location:'', location_type:'other' }); refreshSelected();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const toggleActive = async (col) => {
    try {
      await collegeAPI.update(col._id, { is_active: !col.is_active });
      toast.success(col.is_active ? 'College deactivated' : 'College activated');
      fetchColleges();
    } catch { toast.error('Failed'); }
  };

  const filtered = colleges.filter(c =>
    !search || c.name?.toLowerCase().includes(search.toLowerCase()) ||
    c.subdomain?.toLowerCase().includes(search.toLowerCase()) ||
    c.email?.toLowerCase().includes(search.toLowerCase())
  );

  const setC = (k,v) => setCollegeForm(f => ({ ...f, [k]:v }));
  const setH = (k,v) => setHostelForm(f => ({ ...f, [k]:v }));

  // ── College list view ──────────────────────────────────────────────────────
  if (!selected) return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Colleges" subtitle={`${colleges.length} institutions`}
        actions={<button onClick={() => setShowAddCollege(true)} className="btn-primary"><Plus size={16}/> Add College</button>} />

      <div className="card flex gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3.5 top-3 text-gray-400"/>
          <input className="input pl-10" placeholder="Search by name, subdomain or email..." value={search} onChange={e => setSearch(e.target.value)}/>
        </div>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <div className="space-y-3">
          {filtered.length === 0 && <div className="card text-center py-12 text-gray-400">No colleges found</div>}
          {filtered.map(col => (
            <div key={col._id} className="card hover:shadow-card-hover transition-shadow border border-gray-100">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-slate-200 text-slate-800 flex items-center justify-center font-bold text-lg flex-shrink-0">
                  {col.name?.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-gray-900">{col.name}</h3>
                    <span className="badge badge-purple text-xs">{col.subdomain}</span>
                    <StatusBadge status={col.is_active ? 'active' : 'inactive'}/>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">{col.email} · {col.phone}</p>
                  <p className="text-xs text-gray-400 truncate">{col.address}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button onClick={() => toggleActive(col)} title={col.is_active ? 'Deactivate' : 'Activate'}
                    className="text-gray-400 hover:text-primary-600 transition-colors">
                    {col.is_active ? <ToggleRight size={22} className="text-green-500"/> : <ToggleLeft size={22}/>}
                  </button>
                  <button onClick={() => openCollege(col)} className="btn-primary py-1.5 text-xs">
                    <Eye size={13}/> Manage <ChevronRight size={13}/>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add College Modal */}
      <Modal open={showAddCollege} onClose={() => setShowAddCollege(false)} title="Add New College" size="md">
        <form onSubmit={handleAddCollege} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="College Name" required><input className="input" required value={collegeForm.name} onChange={e=>setC('name',e.target.value)}/></FormField>
            <CollegeSubdomainField value={collegeForm.subdomain} onChange={value => setC('subdomain', value)} domain={portalDomain} />
            <FormField label="Email" required><input className="input" type="email" required value={collegeForm.email} onChange={e=>setC('email',e.target.value)}/></FormField>
            <FormField label="Phone"><input className="input" value={collegeForm.phone} onChange={e=>setC('phone',e.target.value)}/></FormField>
          </div>
          <FormField label="Address"><input className="input" value={collegeForm.address} onChange={e=>setC('address',e.target.value)}/></FormField>
          <div className="border-t border-gray-100 pt-3">
            <p className="text-xs font-semibold text-gray-500 mb-3">Initial Admin Account</p>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Admin Name" required><input className="input" required value={collegeForm.adminName} onChange={e=>setC('adminName',e.target.value)}/></FormField>
              <FormField label="Admin Email" required><input className="input" type="email" required value={collegeForm.adminEmail} onChange={e=>setC('adminEmail',e.target.value)}/></FormField>
              <FormField label="Admin Password" required><input className="input" type="password" required minLength={6} value={collegeForm.adminPassword} onChange={e=>setC('adminPassword',e.target.value)}/></FormField>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowAddCollege(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<Plus size={15}/>} Create College</button>
          </div>
        </form>
      </Modal>
    </div>
  );

  // ── College detail view ────────────────────────────────────────────────────
  return (
    <div className="animate-fade-in space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3 flex-wrap">
        <button onClick={() => setSelected(null)} className="btn-secondary py-2 px-3"><ArrowLeft size={16} aria-hidden="true" /> Back</button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-display font-bold text-gray-900">{selected.name}</h1>
            <span className="badge badge-purple">{selected.subdomain}</span>
            {selected.is_active && collegePortalUrl(selected.subdomain, portalDomain) && (
              <a className="text-sm font-medium text-blue-700 underline" href={collegePortalUrl(selected.subdomain, portalDomain)}
                target="_blank" rel="noopener noreferrer">Open college sign-in</a>
            )}
            <StatusBadge status={selected.is_active ? 'active' : 'inactive'}/>
          </div>
          <p className="text-sm text-gray-500">{selected.email} · {selected.phone}</p>
        </div>
        <button onClick={openEditCollege} className="btn-secondary"><Edit size={15}/> Edit College</button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto bg-white rounded-2xl p-1.5 border border-slate-100 flex-nowrap">
        {TABS.map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-all flex-shrink-0 ${tab===t?'btn-selected':'text-gray-600 hover:bg-slate-50'}`}>
            {t}
          </button>
        ))}
      </div>

      {/* Overview */}
      {tab === 'Overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="card space-y-3">
            <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><Building2 size={15}/> Institution Details</h3>
            {[['Name', selected.name],['Subdomain', selected.subdomain],['Email', selected.email],['Phone', selected.phone],['Address', selected.address]].map(([l,v]) => (
              <div key={l} className="flex justify-between py-2 border-b border-gray-50 last:border-0">
                <span className="text-xs text-gray-400 uppercase tracking-wider">{l}</span>
                <span className="text-sm font-medium text-gray-700 text-right max-w-[200px] truncate">{v || 'Not provided'}</span>
              </div>
            ))}
          </div>
          <div className="space-y-3">
            <div className="card">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2"><Settings size={15}/> Settings</h3>
              {[['Currency', selected.settings?.currency || 'INR'],['Night Curfew', selected.settings?.night_curfew_time || '22:00'],['Morning Roll Call', selected.settings?.morning_roll_call || '06:30'],['QR Attendance', selected.settings?.enable_qr_attendance ? 'Enabled' : 'Disabled']].map(([l,v]) => (
                <div key={l} className="flex justify-between py-2 border-b border-gray-50 last:border-0">
                  <span className="text-xs text-gray-400">{l}</span>
                  <span className="text-sm font-medium text-gray-700">{v}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="card text-center bg-slate-50"><p className="text-2xl font-bold text-primary-700">{campuses.length}</p><p className="text-xs text-gray-500">Campuses</p></div>
              <div className="card text-center bg-blue-50"><p className="text-2xl font-bold text-blue-700">{hostels.length}</p><p className="text-xs text-gray-500">Hostels</p></div>
              <div className="card text-center bg-green-50"><p className="text-2xl font-bold text-green-700">{users.filter(u=>u.is_active).length}</p><p className="text-xs text-gray-500">Staff</p></div>
            </div>
          </div>
        </div>
      )}

      {/* Campuses */}
      {tab === 'Campuses' && (
        <div className="space-y-3">
          <div className="flex justify-end"><button onClick={() => { setCampusForm({name:'',address:''}); setShowAddCampus(true); }} className="btn-primary"><Plus size={15}/> Add Campus</button></div>
          {campuses.length === 0 && <div className="card text-center py-10 text-gray-400">No campuses yet</div>}
          {campuses.map(c => (
            <div key={c._id} className="card flex items-center gap-4">
              <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0"><MapPin size={18} className="text-blue-600"/></div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-800">{c.name}</p>
                <p className="text-xs text-gray-500">{c.address || 'Not provided'}</p>
              </div>
              <button onClick={() => { setEditCampus(c); setCampusForm({ name:c.name, address:c.address||'' }); }} className="btn-secondary py-1.5 text-xs"><Edit size={12}/> Edit</button>
            </div>
          ))}
        </div>
      )}

      {/* Hostels */}
      {tab === 'Hostels' && (
        <div className="space-y-3">
          <div className="flex justify-end"><button onClick={() => { setHostelForm({name:'',gender:'female',total_capacity:'',campus_id:''}); setShowAddHostel(true); }} className="btn-primary"><Plus size={15}/> Add Hostel</button></div>
          {hostels.length === 0 && <div className="card text-center py-10 text-gray-400">No hostels yet</div>}
          {hostels.map(h => (
            <div key={h._id} className="card flex items-center gap-4">
              <div className="w-10 h-10 bg-rose-100 rounded-xl flex items-center justify-center flex-shrink-0"><BedDouble size={18} className="text-rose-600"/></div>
              <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div><p className="text-xs text-gray-400">Name</p><p className="text-sm font-semibold">{h.name}</p></div>
                <div><p className="text-xs text-gray-400">Gender</p><p className="text-sm capitalize">{h.gender}</p></div>
                <div><p className="text-xs text-gray-400">Capacity</p><p className="text-sm">{h.total_capacity}</p></div>
                <div><p className="text-xs text-gray-400">Campus</p><p className="text-sm">{h.campus_id?.name || 'Not provided'}</p></div>
              </div>
              <button onClick={() => { setEditHostel(h); setHostelForm({ name:h.name, gender:h.gender, total_capacity:h.total_capacity, campus_id:h.campus_id?._id||'' }); }} className="btn-secondary py-1.5 text-xs"><Edit size={12}/> Edit</button>
            </div>
          ))}
        </div>
      )}

      {/* Staff */}
      {tab === 'Staff' && (
        <div className="space-y-3">
          <div className="flex justify-end"><button onClick={() => setShowAddUser(true)} className="btn-primary"><Plus size={15}/> Add Staff</button></div>
          {users.length === 0 && <div className="card text-center py-10 text-gray-400">No staff found</div>}
          <div className="card overflow-hidden">
            <table className="min-w-full">
              <thead><tr>
                <th className="table-head">Name</th>
                <th className="table-head">Email</th>
                <th className="table-head">Role</th>
                <th className="table-head">Phone</th>
                <th className="table-head">Status</th>
              </tr></thead>
              <tbody>
                {users.map(u => (
                  <tr key={u._id} className="border-t border-gray-100 hover:bg-slate-50/30">
                    <td className="table-cell font-medium">{u.name}</td>
                    <td className="table-cell text-sm text-gray-500">{u.email}</td>
                    <td className="table-cell"><span className="badge badge-blue capitalize">{u.user_type?.replace('_',' ')}</span></td>
                    <td className="table-cell text-sm">{u.phone || 'Not provided'}</td>
                    <td className="table-cell"><StatusBadge status={u.is_active ? 'active' : 'inactive'}/></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Settings */}
      {tab === 'Settings' && (
        <div className="space-y-5 max-w-2xl">
          <div className="card">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">College Settings</h3>
            <EditSettingsForm college={selected} onSave={async (data) => {
              try { await collegeAPI.update(selected._id, { settings: data }); toast.success('Settings saved'); refreshSelected(); }
              catch { toast.error('Could not save settings'); }
            }}/>
          </div>
          <RazorpaySettingsCard collegeId={selected._id} />
        </div>
      )}

      {/* Edit College Modal */}
      <Modal open={showEditCollege} onClose={() => setShowEditCollege(false)} title="Edit College" size="md">
        <form onSubmit={handleEditCollege} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="College Name" required><input className="input" required value={collegeForm.name} onChange={e=>setC('name',e.target.value)}/></FormField>
            <CollegeSubdomainField value={collegeForm.subdomain} onChange={value => setC('subdomain', value)} domain={portalDomain} />
            <FormField label="Email"><input className="input" type="email" value={collegeForm.email} onChange={e=>setC('email',e.target.value)}/></FormField>
            <FormField label="Phone"><input className="input" value={collegeForm.phone} onChange={e=>setC('phone',e.target.value)}/></FormField>
          </div>
          <FormField label="Address"><input className="input" value={collegeForm.address} onChange={e=>setC('address',e.target.value)}/></FormField>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowEditCollege(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<Check size={15}/>} Save Changes</button>
          </div>
        </form>
      </Modal>

      {/* Add Campus Modal */}
      <Modal open={showAddCampus} onClose={() => setShowAddCampus(false)} title="Add Campus" size="sm">
        <form onSubmit={handleAddCampus} className="space-y-4">
          <FormField label="Campus Name" required><input className="input" required value={campusForm.name} onChange={e=>setCampusForm(f=>({...f,name:e.target.value}))}/></FormField>
          <FormField label="Address"><input className="input" value={campusForm.address} onChange={e=>setCampusForm(f=>({...f,address:e.target.value}))}/></FormField>
          <div className="flex justify-end gap-3"><button type="button" onClick={() => setShowAddCampus(false)} className="btn-secondary">Cancel</button><button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:null} Add</button></div>
        </form>
      </Modal>

      {/* Edit Campus Modal */}
      <Modal open={!!editCampus} onClose={() => setEditCampus(null)} title="Edit Campus" size="sm">
        <form onSubmit={handleEditCampus} className="space-y-4">
          <FormField label="Campus Name" required><input className="input" required value={campusForm.name} onChange={e=>setCampusForm(f=>({...f,name:e.target.value}))}/></FormField>
          <FormField label="Address"><input className="input" value={campusForm.address} onChange={e=>setCampusForm(f=>({...f,address:e.target.value}))}/></FormField>
          <div className="flex justify-end gap-3"><button type="button" onClick={() => setEditCampus(null)} className="btn-secondary">Cancel</button><button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:null} Save</button></div>
        </form>
      </Modal>

      {/* Add Hostel Modal */}
      <Modal open={showAddHostel} onClose={() => setShowAddHostel(false)} title="Add Hostel" size="sm">
        <form onSubmit={handleAddHostel} className="space-y-4">
          <FormField label="Hostel Name" required><input className="input" required value={hostelForm.name} onChange={e=>setH('name',e.target.value)}/></FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Gender">
              <select className="input" value={hostelForm.gender} onChange={e=>setH('gender',e.target.value)}>
                {GENDERS.map(g=><option key={g} value={g} className="capitalize">{g}</option>)}
              </select>
            </FormField>
            <FormField label="Total Capacity"><input className="input" type="number" value={hostelForm.total_capacity} onChange={e=>setH('total_capacity',e.target.value)}/></FormField>
          </div>
          <FormField label="Campus">
            <select className="input" value={hostelForm.campus_id} onChange={e=>setH('campus_id',e.target.value)}>
              <option value="">No campus</option>
              {campuses.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </FormField>
          <div className="flex justify-end gap-3"><button type="button" onClick={() => setShowAddHostel(false)} className="btn-secondary">Cancel</button><button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:null} Add Hostel</button></div>
        </form>
      </Modal>

      {/* Edit Hostel Modal */}
      <Modal open={!!editHostel} onClose={() => setEditHostel(null)} title="Edit Hostel" size="sm">
        <form onSubmit={handleEditHostel} className="space-y-4">
          <FormField label="Hostel Name" required><input className="input" required value={hostelForm.name} onChange={e=>setH('name',e.target.value)}/></FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Gender">
              <select className="input" value={hostelForm.gender} onChange={e=>setH('gender',e.target.value)}>
                {GENDERS.map(g=><option key={g} value={g} className="capitalize">{g}</option>)}
              </select>
            </FormField>
            <FormField label="Total Capacity"><input className="input" type="number" value={hostelForm.total_capacity} onChange={e=>setH('total_capacity',e.target.value)}/></FormField>
          </div>
          <div className="flex justify-end gap-3"><button type="button" onClick={() => setEditHostel(null)} className="btn-secondary">Cancel</button><button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:null} Save</button></div>
        </form>
      </Modal>

      {/* Add User Modal */}
      <Modal open={showAddUser} onClose={() => setShowAddUser(false)} title="Add Staff Member" size="sm">
        <form onSubmit={handleAddUser} className="space-y-4">
          <FormField label="Full Name" required><input className="input" required value={userForm.name} onChange={e=>setUserForm(f=>({...f,name:e.target.value}))}/></FormField>
          <FormField label="Email" required><input className="input" type="email" required value={userForm.email} onChange={e=>setUserForm(f=>({...f,email:e.target.value}))}/></FormField>
          <FormField label="Password" required><input className="input" type="password" required value={userForm.password} onChange={e=>setUserForm(f=>({...f,password:e.target.value}))}/></FormField>
          <FormField label="Phone"><input className="input" value={userForm.phone} onChange={e=>setUserForm(f=>({...f,phone:e.target.value}))}/></FormField>
          <FormField label="Role">
            <select className="input" value={userForm.user_type} onChange={e=>setUserForm(f=>({...f,user_type:e.target.value}))}>
              {['college_admin','warden','mess_admin','security_guard','staff'].map(r=><option key={r} value={r} className="capitalize">{r.replace('_',' ')}</option>)}
            </select>
          </FormField>
          {userForm.user_type === 'staff' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Designation">
                  <input className="input" placeholder="e.g. Librarian" value={userForm.designation} onChange={e=>setUserForm(f=>({...f,designation:e.target.value}))}/>
                </FormField>
                <FormField label="Department">
                  <input className="input" placeholder="Optional" value={userForm.department} onChange={e=>setUserForm(f=>({...f,department:e.target.value}))}/>
                </FormField>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Location">
                  <input className="input" placeholder="e.g. Central Library" value={userForm.location} onChange={e=>setUserForm(f=>({...f,location:e.target.value}))}/>
                </FormField>
                <FormField label="Location type">
                  <select className="input" value={userForm.location_type} onChange={e=>setUserForm(f=>({...f,location_type:e.target.value}))}>
                    {[['library','Library'],['medical','Medical'],['college_office','College office'],['sports','Sports'],['lab','Lab'],['other','Other']].map(([val, lbl])=><option key={val} value={val}>{lbl}</option>)}
                  </select>
                </FormField>
              </div>
            </>
          )}
          <div className="flex justify-end gap-3"><button type="button" onClick={() => setShowAddUser(false)} className="btn-secondary">Cancel</button><button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:null} Create User</button></div>
        </form>
      </Modal>
    </div>
  );
}

function RazorpaySettingsCard({ collegeId }) {
  const [form, setForm] = useState({ razorpay_enabled: false, razorpay_key_id: '', razorpay_key_secret: '', razorpay_webhook_secret: '' });
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    collegeAPI.getPayments(collegeId)
      .then(({ data }) => {
        if (!active) return;
        setMeta(data.data);
        setForm({
          razorpay_enabled: Boolean(data.data.razorpay_enabled),
          razorpay_key_id: data.data.razorpay_key_id || '',
          razorpay_key_secret: '',
          razorpay_webhook_secret: '',
        });
      })
      .catch(() => { if (active) toast.error('Could not load Razorpay settings'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [collegeId]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await collegeAPI.updatePayments(collegeId, form);
      setMeta(data.data);
      setForm(f => ({ ...f, razorpay_key_secret: '', razorpay_webhook_secret: '' }));
      toast.success('Razorpay settings saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save Razorpay settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="card flex justify-center py-8"><Spinner /></div>;

  return (
    <div className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-gray-800">Razorpay Online Payments</h3>
          <p className="text-xs text-slate-600 mt-0.5">Student payments settle directly into this college’s own Razorpay account. Secrets are encrypted at rest and never shown again.</p>
        </div>
        <span className={`badge ${meta?.razorpay_enabled ? 'badge-green' : 'badge-gray'}`}>
          {meta?.razorpay_enabled ? 'Enabled' : 'Disabled'}
        </span>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-slate-700">
          <input type="checkbox" checked={form.razorpay_enabled}
            onChange={e => setForm(f => ({ ...f, razorpay_enabled: e.target.checked }))} className="rounded" />
          Enable online fee payments for this college
        </label>

        <FormField label="Razorpay Key ID">
          <input className="input font-mono text-xs" placeholder="rzp_test_... or rzp_live_..." autoCapitalize="none" spellCheck={false}
            value={form.razorpay_key_id} onChange={e => setForm(f => ({ ...f, razorpay_key_id: e.target.value }))} />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label={`Key Secret ${meta?.has_key_secret ? '(saved — leave blank to keep)' : ''}`}>
            <input className="input font-mono text-xs" type="password" autoComplete="new-password"
              placeholder={meta?.has_key_secret ? 'Saved' : 'Enter key secret'}
              value={form.razorpay_key_secret} onChange={e => setForm(f => ({ ...f, razorpay_key_secret: e.target.value }))} />
          </FormField>
          <FormField label={`Webhook Secret ${meta?.has_webhook_secret ? '(saved — leave blank to keep)' : ''}`}>
            <input className="input font-mono text-xs" type="password" autoComplete="new-password"
              placeholder={meta?.has_webhook_secret ? 'Saved' : 'Enter webhook secret'}
              value={form.razorpay_webhook_secret} onChange={e => setForm(f => ({ ...f, razorpay_webhook_secret: e.target.value }))} />
          </FormField>
        </div>

        {meta?.webhook_url && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
            <p className="text-xs font-semibold text-slate-700">Webhook URL (configure payment.captured &amp; order.paid in Razorpay Dashboard)</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="text-xs text-slate-800 break-all flex-1">{meta.webhook_url}</code>
              <button type="button" className="btn-secondary py-1 px-2.5 text-xs"
                onClick={async () => {
                  try { await navigator.clipboard.writeText(meta.webhook_url); toast.success('Webhook URL copied'); }
                  catch { toast.error('Copy the webhook URL manually'); }
                }}>Copy</button>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? <Spinner size="sm" /> : null} Save Razorpay Settings
          </button>
        </div>
      </form>
    </div>
  );
}

function EditSettingsForm({ college, onSave }) {
  const [form, setForm] = useState({
    currency:              college.settings?.currency || 'INR',
    night_curfew_time:     college.settings?.night_curfew_time || '22:00',
    morning_roll_call:     college.settings?.morning_roll_call || '06:30',
    enable_qr_attendance:  college.settings?.enable_qr_attendance ?? true,
    late_fine_per_hour:    college.settings?.late_fine_per_hour || 50,
    outing_fine_per_hour:  college.settings?.outing_fine_per_hour || 25,
  });
  const [saving, setSaving] = useState(false);
  const set = (k,v) => setForm(f=>({...f,[k]:v}));
  const save = async (e) => { e.preventDefault(); setSaving(true); await onSave(form); setSaving(false); };
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Currency"><input className="input" value={form.currency} onChange={e=>set('currency',e.target.value)}/></FormField>
        <FormField label="Night Curfew"><input className="input" type="time" value={form.night_curfew_time} onChange={e=>set('night_curfew_time',e.target.value)}/></FormField>
        <FormField label="Morning Roll Call"><input className="input" type="time" value={form.morning_roll_call} onChange={e=>set('morning_roll_call',e.target.value)}/></FormField>
        <FormField label="Late Return Fine (₹/hr)"><input className="input" type="number" value={form.late_fine_per_hour} onChange={e=>set('late_fine_per_hour',parseInt(e.target.value))}/></FormField>
        <FormField label="Outing Late Fine (₹/hr)"><input className="input" type="number" value={form.outing_fine_per_hour} onChange={e=>set('outing_fine_per_hour',parseInt(e.target.value))}/></FormField>
      </div>
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={form.enable_qr_attendance} onChange={e=>set('enable_qr_attendance',e.target.checked)} className="rounded"/>
        <span className="text-sm text-gray-700">Enable QR Attendance</span>
      </label>
      <button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:null} Save Settings</button>
    </form>
  );
}
