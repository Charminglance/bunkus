import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { studentAPI, hostelAPI, studentExtraAPI, collegeAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Modal, Table, StatusBadge, Spinner, Pagination, FormField, EmptyState } from '../components/common/UI';
import { Users, Plus, Search, Upload, Download, Eye, FileSpreadsheet, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { STUDY_YEARS as YEARS, BLOOD_GROUPS, COURSES, DEPARTMENTS, STATES, withCurrent } from '../constants/options';

export default function Students() {
  const navigate = useNavigate();
  const { isRole, selectedCollegeId } = useAuth();
  const isSuperAdmin = isRole('super_admin');
  const canImport = isRole('super_admin', 'college_admin');
  const [colleges, setColleges] = useState([]);
  const [importCollegeId, setImportCollegeId] = useState('');
  const [students,   setStudents]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [page,       setPage]       = useState(1);
  const [pages,      setPages]      = useState(1);
  const [search,     setSearch]     = useState('');
  const [hostelFilter, setHostelFilter] = useState('');
  const [hostels,    setHostels]    = useState([]);
  const [showAdd,    setShowAdd]    = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [saving,     setSaving]     = useState(false);
  const [importing,  setImporting]  = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const fileRef = useRef();

  const [form, setForm] = useState({
    name:'', email:'', phone:'', reg_no:'', hostel_admission_no:'', college_id:'', course:'', department:'', year:'',
    blood_group:'', address:'', city:'', state:'', pincode:'', dob:'',
    parentName:'', parentPhone:'', parentEmail:'', parentRelation:'father',
  });

  const fetchStudents = useCallback(() => {
    setLoading(true);
    const params = { page, limit:15 };
    if (search)      params.search    = search;
    if (hostelFilter) params.hostel_id = hostelFilter;
    if (selectedCollegeId) params.college_id = selectedCollegeId;
    studentAPI.list(params)
      .then(r => { setStudents(r.data.data); setPages(r.data.pages || 1); })
      .catch(() => toast.error('Failed to load students'))
      .finally(() => setLoading(false));
  }, [page, search, hostelFilter, selectedCollegeId]);

  useEffect(() => { fetchStudents(); }, [fetchStudents]);
  useEffect(() => { hostelAPI.list(selectedCollegeId ? { college_id: selectedCollegeId } : undefined).then(r=>setHostels(r.data.data)); }, [selectedCollegeId]);
  useEffect(() => { if (isSuperAdmin) collegeAPI.list().then(r => setColleges(r.data.data)).catch(() => {}); }, [isSuperAdmin]);

  // When super admin picks a college, prefill the college in the Add Student form.
  useEffect(() => {
    if (isSuperAdmin && selectedCollegeId) setForm(f => ({ ...f, college_id: selectedCollegeId }));
  }, [isSuperAdmin, selectedCollegeId]);

  // Reset the hostel filter when the chosen college changes.
  useEffect(() => { setHostelFilter(''); setPage(1); }, [selectedCollegeId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name||!form.email||!form.reg_no) return toast.error('Fill required fields (Name, Email, Reg No)');
    if (isSuperAdmin && !form.college_id) return toast.error('Select a college');
    setSaving(true);
    try {
      await studentAPI.create(form);
      toast.success('Student registered');
      setShowAdd(false);
      setForm({ name:'',email:'',phone:'',reg_no:'',hostel_admission_no:'',college_id:'',course:'',department:'',year:'',blood_group:'',address:'',city:'',state:'',pincode:'',dob:'',parentName:'',parentPhone:'',parentEmail:'',parentRelation:'father' });
      fetchStudents();
    } catch(err) { toast.error(err.response?.data?.message||'Failed'); }
    finally { setSaving(false); }
  };

  const handleImport = async () => {
    if (!importFile) return toast.error('Select a file first');
    if (isSuperAdmin && !importCollegeId) return toast.error('Select a college for the import');
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      if (isSuperAdmin) fd.append('college_id', importCollegeId);
      const res = await studentAPI.bulkImport(fd);
      setImportResult(res.data.data);
      toast.success(`Imported: ${res.data.data.success} students`);
      fetchStudents();
    } catch(err) { toast.error(err.response?.data?.message||'Import failed'); }
    finally { setImporting(false); }
  };

  const set = (k,v) => setForm(f=>({...f,[k]:v}));

  const columns = [
    { key:'user_id', label:'Student', render:(u,row)=>(
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-400 to-teal-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
          {u?.name?.charAt(0)?.toUpperCase()}
        </div>
        <div><p className="text-sm font-semibold">{u?.name}</p><p className="text-xs text-slate-600">{row.reg_no}</p></div>
      </div>
    )},
    { key:'department', label:'Course / Year', render:(d,row)=><div><p className="text-sm">{d||'Not provided'}</p><p className="text-xs text-gray-400">{row.year}</p></div> },
    { key:'hostel_id', label:'Room', render:(h,row)=><div><p className="text-sm">{h?.name||'Not allocated'}</p><p className="text-xs text-gray-400">{row.room_id?.room_number?`Room ${row.room_id.room_number}`:''}</p></div> },
    { key:'user_id', label:'Contact', render:u=><div><p className="text-xs text-gray-600 truncate max-w-[140px]">{u?.email}</p><p className="text-xs text-gray-400">{u?.phone}</p></div> },
    { key:'is_active', label:'Status', render:v=><StatusBadge status={v?'active':'inactive'}/> },
    { key:'_id', label:'', render:id=>(
      <button onClick={()=>navigate(`/students/${id}`)} className="btn-secondary py-1.5 text-xs"><Eye size={13}/> View</button>
    )},
  ];

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Students" subtitle={`${students.length} shown`} actions={
        <div className="flex gap-2 flex-wrap">
          {canImport && (
            <button onClick={()=>studentExtraAPI.getTemplate()} className="btn-secondary text-xs">
              <FileSpreadsheet size={14}/> Template
            </button>
          )}
          <button onClick={()=>studentExtraAPI.exportStudents({ ...(hostelFilter?{hostel_id:hostelFilter}:{}), ...(selectedCollegeId?{college_id:selectedCollegeId}:{}) })} className="btn-secondary text-xs">
            <Download size={14}/> Export
          </button>
          {canImport && (
            <button onClick={()=>setShowImport(true)} className="btn-secondary">
              <Upload size={16}/> Bulk Import
            </button>
          )}
          <button onClick={()=>setShowAdd(true)} className="btn-primary">
            <Plus size={16}/> Add Student
          </button>
        </div>
      }/>

      {/* Filters */}
      <div className="card flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3.5 top-3 text-gray-400"/>
          <input className="input pl-10" placeholder="Search name or reg no..."
            value={search} onChange={e=>{ setSearch(e.target.value); setPage(1); }}/>
        </div>
        <select className="input max-w-xs" value={hostelFilter} onChange={e=>{ setHostelFilter(e.target.value); setPage(1); }}>
          <option value="">All Hostels</option>
          {hostels.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}
        </select>
      </div>

      <div className="card">
        {loading ? <div className="flex justify-center py-12"><Spinner /></div>
          : students.length === 0
            ? <EmptyState icon={Users} title="No students found" subtitle="Add your first student or bulk import from Excel"
                action={<button onClick={()=>setShowAdd(true)} className="btn-primary"><Plus size={15}/> Add Student</button>} />
            : <>
                <Table columns={columns} data={students} loading={false} />
                <Pagination page={page} pages={pages} onChange={setPage} />
              </>
        }
      </div>

      {/* Add Student Modal */}
      <Modal open={showAdd} onClose={()=>setShowAdd(false)} title="Register New Student" size="xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          {isSuperAdmin && (
            <FormField label="College" required>
              <select className="input" required value={form.college_id} onChange={e=>set('college_id',e.target.value)}>
                <option value="">Select College</option>
                {colleges.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </FormField>
          )}
          <div>
            <h4 className="text-xs font-bold text-primary-600 uppercase tracking-wider mb-3">Personal Information</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Full Name" required><input className="input" required value={form.name} onChange={e=>set('name',e.target.value)} placeholder="Anjali Krishna"/></FormField>
              <FormField label="Registration No." required><input className="input" required value={form.reg_no} onChange={e=>set('reg_no',e.target.value)} placeholder="SM2024001"/></FormField>
              <FormField label="Hostel Admission No."><input className="input" value={form.hostel_admission_no} onChange={e=>set('hostel_admission_no',e.target.value)} placeholder="MESCEKT18133"/></FormField>
              <FormField label="Email" required><input className="input" type="email" required value={form.email} onChange={e=>set('email',e.target.value)} placeholder="anjali@college.edu"/></FormField>
              <FormField label="Phone"><input className="input" value={form.phone} onChange={e=>set('phone',e.target.value)} placeholder="9xxxxxxxxx"/></FormField>
              <FormField label="Date of Birth"><input className="input" type="date" value={form.dob} onChange={e=>set('dob',e.target.value)}/></FormField>
              <FormField label="Blood Group"><select className="input" value={form.blood_group} onChange={e=>set('blood_group',e.target.value)}><option value="">Select</option>{BLOOD_GROUPS.map(b=><option key={b} value={b}>{b}</option>)}</select></FormField>
            </div>
          </div>
          <div>
            <h4 className="text-xs font-bold text-primary-600 uppercase tracking-wider mb-3">Academic Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField label="Course">
                <select className="input" value={form.course} onChange={e=>set('course',e.target.value)}>
                  <option value="">Select Course</option>
                  {withCurrent(COURSES, form.course).map(c=><option key={c} value={c}>{c}</option>)}
                </select>
              </FormField>
              <FormField label="Department">
                <select className="input" value={form.department} onChange={e=>set('department',e.target.value)}>
                  <option value="">Select Department</option>
                  {withCurrent(DEPARTMENTS, form.department).map(d=><option key={d} value={d}>{d}</option>)}
                </select>
              </FormField>
              <FormField label="Year"><select className="input" value={form.year} onChange={e=>set('year',e.target.value)}><option value="">Select Year</option>{withCurrent(YEARS, form.year).map(y=><option key={y} value={y}>{y}</option>)}</select></FormField>
            </div>
          </div>
          <div>
            <h4 className="text-xs font-bold text-primary-600 uppercase tracking-wider mb-3">Address</h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FormField label="Address"><input className="input" value={form.address} onChange={e=>set('address',e.target.value)}/></FormField>
              <FormField label="City"><input className="input" value={form.city} onChange={e=>set('city',e.target.value)} placeholder="Thrissur"/></FormField>
              <FormField label="State">
                <select className="input" value={form.state} onChange={e=>set('state',e.target.value)}>
                  <option value="">Select State</option>
                  {withCurrent(STATES, form.state).map(s=><option key={s} value={s}>{s}</option>)}
                </select>
              </FormField>
              <FormField label="Pincode"><input className="input" value={form.pincode} onChange={e=>set('pincode',e.target.value)}/></FormField>
            </div>
          </div>
          <div>
            <h4 className="text-xs font-bold text-primary-600 uppercase tracking-wider mb-3">Parent / Guardian</h4>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Parent Name"><input className="input" value={form.parentName} onChange={e=>set('parentName',e.target.value)}/></FormField>
              <FormField label="Relation"><select className="input" value={form.parentRelation} onChange={e=>set('parentRelation',e.target.value)}><option value="father">Father</option><option value="mother">Mother</option><option value="guardian">Guardian</option></select></FormField>
              <FormField label="Parent Phone"><input className="input" value={form.parentPhone} onChange={e=>set('parentPhone',e.target.value)}/></FormField>
              <FormField label="Parent Email"><input className="input" type="email" value={form.parentEmail} onChange={e=>set('parentEmail',e.target.value)}/></FormField>
            </div>
          </div>
          <p className="text-xs text-gray-400">Default password = Registration No. Student can change after first login.</p>
          <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
            <button type="button" onClick={()=>setShowAdd(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<Plus size={15}/>} Register Student</button>
          </div>
        </form>
      </Modal>

      {/* Bulk Import Modal */}
      <Modal open={showImport} onClose={()=>{ setShowImport(false); setImportFile(null); setImportResult(null); }} title="Bulk Import Students" size="md">
        <div className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800 space-y-1">
            <p className="font-semibold">Instructions:</p>
            <p>1. Download the template below</p>
            <p>2. Fill in student data (one per row)</p>
            <p>3. Upload the completed file</p>
            <p>4. Default password for each student = their Reg No</p>
          </div>

          <button onClick={()=>studentExtraAPI.getTemplate()} className="btn-secondary w-full justify-center">
            <FileSpreadsheet size={15}/> Download Import Template (.xlsx)
          </button>

          {isSuperAdmin && (
            <FormField label="College" required>
              <select className="input" required value={importCollegeId || selectedCollegeId} onChange={e=>setImportCollegeId(e.target.value)}>
                <option value="">Select College</option>
                {colleges.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </FormField>
          )}

          <div>
            <label className="label">Upload Filled Excel File</label>
            <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center cursor-pointer hover:border-primary-400 transition-colors"
              onClick={()=>fileRef.current?.click()}>
              <Upload size={24} className="mx-auto text-gray-300 mb-2"/>
              {importFile
                ? <p className="text-sm font-semibold text-primary-600">{importFile.name}</p>
                : <p className="text-sm text-gray-400">Click to choose .xlsx file</p>
              }
              <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden"
                onChange={e=>{ setImportFile(e.target.files[0]); setImportResult(null); }}/>
            </div>
          </div>

          {importResult && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-green-50 rounded-xl p-3 text-center">
                  <p className="text-2xl font-bold text-green-700">{importResult.success}</p>
                  <p className="text-xs text-green-600">Imported successfully</p>
                </div>
                <div className="bg-red-50 rounded-xl p-3 text-center">
                  <p className="text-2xl font-bold text-red-700">{importResult.failed}</p>
                  <p className="text-xs text-red-600">Failed</p>
                </div>
              </div>
              {importResult.errors?.length > 0 && (
                <div className="bg-red-50 rounded-xl p-3">
                  <p className="text-xs font-semibold text-red-700 mb-2"><AlertCircle size={12} className="inline mr-1"/>Errors:</p>
                  {importResult.errors.slice(0,5).map((e,i)=>(
                    <p key={i} className="text-xs text-red-600">{e.row}: {e.error}</p>
                  ))}
                  {importResult.errors.length > 5 && <p className="text-xs text-red-400">...and {importResult.errors.length-5} more</p>}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button onClick={()=>{ setShowImport(false); setImportFile(null); setImportResult(null); }} className="btn-secondary">Close</button>
            {importFile && !importResult && (
              <button onClick={handleImport} disabled={importing} className="btn-primary">
                {importing?<Spinner size="sm"/>:<Upload size={15}/>} Import Students
              </button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
