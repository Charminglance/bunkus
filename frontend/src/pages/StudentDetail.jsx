import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { studentAPI, studentDetailAPI, studentExtraAPI, hostelAPI, roomAPI } from '../api';
import { Modal, ConfirmDialog, PageHeader, StatusBadge, FormField, Spinner } from '../components/common/UI';
import { ArrowLeft, BedDouble, QrCode, LogOut, Plus, Trash2, Upload, Edit, KeyRound, Copy } from 'lucide-react';
import DocumentDownload from "../components/common/DocumentDownload";
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { ACADEMIC_YEARS, CURRENT_ACADEMIC_YEAR, STUDY_YEARS, BLOOD_GROUPS, COURSES, DEPARTMENTS, STATES, EMERGENCY_RELATIONS, DISCIPLINARY_ACTIONS, withCurrent } from '../constants/options';

const TABS = ['Profile','Room','Parents','Emergency','Medical','Disciplinary','Documents','QR Code'];

export default function StudentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const fileRef = useRef();
  const [tab, setTab]         = useState('Profile');
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [hostels, setHostels] = useState([]);
  const [rooms, setRooms]     = useState([]);
  const [beds, setBeds]       = useState([]);

  // modal states
  const [showAllocate, setShowAllocate]   = useState(false);
  const [showCheckout, setShowCheckout]   = useState(false);
  const [showAddParent, setShowAddParent] = useState(false);
  const [showAddEmerg, setShowAddEmerg]   = useState(false);
  const [showAddDisc, setShowAddDisc]     = useState(false);
  const [showEditMed, setShowEditMed]     = useState(false);
  const [showUploadDoc, setShowUploadDoc] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [profileEditForm, setProfileEditForm] = useState({});

  const [allocForm, setAllocForm]       = useState({ hostel_id:'', room_id:'', bed_id:'', academic_year: CURRENT_ACADEMIC_YEAR });
  const [checkoutForm, setCheckoutForm] = useState({ reason:'graduated', remarks:'', override_reason:'' });
  const [parentForm, setParentForm]     = useState({ name:'', relation:'father', phone:'', email:'' });
  const [emergForm, setEmergForm]       = useState({ name:'', relation:'', phone:'' });
  const [discForm, setDiscForm]         = useState({ date_of_incident:'', description:'', severity:'low', action_taken:'' });
  const [medForm, setMedForm]           = useState({ condition_summary:'', allergies:'', medications:'', doctor_name:'', doctor_phone:'', insurance_no:'' });
  const [docForm, setDocForm]           = useState({ doc_type:'aadhaar', file:null });
  const [duesWarning, setDuesWarning]   = useState(null);
  const [saving, setSaving]             = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetResult, setResetResult]   = useState(null);
  const [resetting, setResetting]       = useState(false);

  const handleResetPassword = async () => {
    setResetting(true);
    try {
      const res = await studentExtraAPI.resetPassword(id);
      setShowResetConfirm(false);
      setResetResult(res.data.data);
      toast.success('Temporary password generated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not reset password');
    } finally {
      setResetting(false);
    }
  };

  const fetchStudent = () => {
    setLoading(true);
    studentAPI.get(id).then(r => {
      setData(r.data.data);
      // Pre-fill medical form
      if (r.data.data.medical) {
        const m = r.data.data.medical;
        setMedForm({ condition_summary:m.condition_summary||'', allergies:(m.allergies||[]).join(', '), medications:(m.medications||[]).join(', '), doctor_name:m.doctor_name||'', doctor_phone:m.doctor_phone||'', insurance_no:m.insurance_no||'' });
      }
    }).catch(()=>toast.error('Failed to load')).finally(()=>setLoading(false));
  };

  useEffect(()=>{ fetchStudent(); hostelAPI.list().then(r=>setHostels(r.data.data)); },[id]);
  useEffect(()=>{ if(allocForm.hostel_id) roomAPI.list({ hostel_id:allocForm.hostel_id, status:'available' }).then(r=>setRooms(r.data.data)); },[allocForm.hostel_id]);
  useEffect(()=>{ if(allocForm.room_id) roomAPI.beds(allocForm.room_id).then(r=>setBeds(r.data.data.filter(b=>!b.occupied))); },[allocForm.room_id]);

  const handleAllocate = async () => {
    if (!allocForm.hostel_id||!allocForm.room_id) return toast.error('Select hostel and room');
    setSaving(true);
    try { await studentAPI.allocate(id, allocForm); toast.success('Room allocated'); setShowAllocate(false); fetchStudent(); }
    catch(err) { toast.error(err.response?.data?.message||'Failed'); } finally { setSaving(false); }
  };

  const handleCheckout = async (override=false) => {
    setSaving(true);
    try {
      const payload = { ...checkoutForm };
      if (override) payload.override_reason = checkoutForm.override_reason;
      await studentAPI.checkout(id, payload);
      toast.success('Student checked out'); setShowCheckout(false); setDuesWarning(null); fetchStudent();
    } catch(err) {
      if (err.response?.data?.requires_override) setDuesWarning(err.response.data);
      else toast.error(err.response?.data?.message||'Failed');
    } finally { setSaving(false); }
  };

  const handleAddParent = async (e) => {
    e.preventDefault(); setSaving(true);
    try { await studentDetailAPI.addParent(id, parentForm); toast.success('Parent added'); setShowAddParent(false); setParentForm({name:'',relation:'father',phone:'',email:''}); fetchStudent(); }
    catch(err) { toast.error(err.response?.data?.message||'Failed'); } finally { setSaving(false); }
  };

  const handleAddEmerg = async (e) => {
    e.preventDefault(); setSaving(true);
    try { await studentDetailAPI.addEmergencyContact(id, emergForm); toast.success('Contact added'); setShowAddEmerg(false); setEmergForm({name:'',relation:'',phone:''}); fetchStudent(); }
    catch(err) { toast.error(err.response?.data?.message||'Failed'); } finally { setSaving(false); }
  };

  const handleDeleteEmerg = async (cid) => {
    try { await studentDetailAPI.deleteEmergencyContact(id, cid); toast.success('Deleted'); fetchStudent(); }
    catch { toast.error('Failed'); }
  };

  const handleAddDisc = async (e) => {
    e.preventDefault(); setSaving(true);
    try { await studentDetailAPI.addDisciplinary(id, discForm); toast.success('Record added'); setShowAddDisc(false); setDiscForm({date_of_incident:'',description:'',severity:'low',action_taken:''}); fetchStudent(); }
    catch(err) { toast.error(err.response?.data?.message||'Failed'); } finally { setSaving(false); }
  };

  const handleUpdateMed = async (e) => {
    e.preventDefault(); setSaving(true);
    const payload = { ...medForm, allergies: medForm.allergies.split(',').map(s=>s.trim()).filter(Boolean), medications: medForm.medications.split(',').map(s=>s.trim()).filter(Boolean) };
    try { await studentDetailAPI.updateMedical(id, payload); toast.success('Medical updated'); setShowEditMed(false); fetchStudent(); }
    catch(err) { toast.error(err.response?.data?.message||'Failed'); } finally { setSaving(false); }
  };

  const handleUploadDoc = async (e) => {
    e.preventDefault(); if (!docForm.file) return toast.error('Select a file');
    setSaving(true);
    const fd = new FormData(); fd.append('file', docForm.file); fd.append('doc_type', docForm.doc_type);
    try { await studentDetailAPI.uploadDoc(id, fd); toast.success('Document uploaded'); setShowUploadDoc(false); setDocForm({doc_type:'aadhaar',file:null}); fetchStudent(); }
    catch(err) { toast.error(err.response?.data?.message||'Failed'); } finally { setSaving(false); }
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!data) return <PageHeader title="Student not found"
    actions={<button type="button" onClick={() => navigate(-1)} className="btn-secondary"><ArrowLeft size={16} aria-hidden="true" /> Back</button>} />;

  const { student, parents=[], emergency=[], docs=[], medical, disciplinary=[], allocation } = data;
  const user = student?.user_id;

  return (
    <div className="animate-fade-in space-y-5">
      {/* Header */}
      <PageHeader title={user?.name || 'Student profile'}
        subtitle={<span className="flex flex-wrap items-center gap-2">
          <span className="badge badge-purple">{student.reg_no}</span>
          {student.department && <span className="badge badge-blue">{student.department}</span>}
          {student.year && <span className="badge badge-gray">{student.year}</span>}
          <StatusBadge status={student.is_active ? 'active' : 'inactive'} />
        </span>}
        actions={<>
          <button type="button" onClick={() => navigate(-1)} className="btn-secondary"><ArrowLeft size={16} aria-hidden="true" /> Back</button>
          {student.is_active && <>
            <button type="button" onClick={() => setShowResetConfirm(true)} className="btn-secondary"><KeyRound size={15} aria-hidden="true" /> Reset Password</button>
            <button type="button" onClick={() => setShowAllocate(true)} className="btn-secondary"><BedDouble size={15} aria-hidden="true" /> Allocate</button>
            <button type="button" onClick={() => setShowCheckout(true)} className="btn-danger"><LogOut size={15} aria-hidden="true" /> Checkout</button>
          </>}
        </>} />

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto bg-white rounded-2xl p-1.5 border border-slate-100 flex-nowrap">
        {TABS.map(t=>(
          <button key={t} onClick={()=>setTab(t)} className={`px-3 py-2 rounded-md text-xs sm:text-sm font-medium whitespace-nowrap transition-all ${tab===t?'btn-selected':'text-gray-600 hover:bg-slate-50'}`}>{t}</button>
        ))}
      </div>

      {/* Content */}
      <div className="card animate-slide-in">
        {/* Profile */}
        {tab==='Profile'&&(
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
              {[['College',student.college_id?.name||'Not provided'],['Full Name',user?.name],['Email',user?.email],['Phone',user?.phone],['Reg No.',student.reg_no],['Hostel Admission No.',student.hostel_admission_no||'Not provided'],['Course',student.course],['Department',student.department],['Year',student.year],['Blood Group',student.blood_group],['Date of Birth',student.dob?format(new Date(student.dob),'dd MMM yyyy'):null],['Address',student.address],['City',student.city],['State',student.state],['Pincode',student.pincode],['Last Login',user?.last_login?format(new Date(user.last_login),'dd MMM yyyy, HH:mm'):'Never']].map(([l,v])=>(
                <div key={l}><p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{l}</p><p className="text-sm text-gray-800 mt-0.5">{v||<span className="text-gray-300">Not provided</span>}</p></div>
              ))}
            </div>
            <div className="flex justify-end">
              <button onClick={()=>{ setProfileEditForm({ course:student.course||'', department:student.department||'', year:student.year||'', blood_group:student.blood_group||'', address:student.address||'', city:student.city||'', state:student.state||'', pincode:student.pincode||'', phone:student.user_id?.phone||'' }); setShowEditProfile(true); }} className="btn-secondary text-xs"><Edit size={13}/> Edit Profile</button>
            </div>
          </div>
        )}

        {/* Room */}
        {tab==='Room'&&(
          allocation?<div className="grid grid-cols-2 sm:grid-cols-3 gap-4">{[['Hostel',allocation.hostel_id?.name],['Room',allocation.room_id?.room_number],['Bed',allocation.bed_id?.bed_label||'Not provided'],['Year',allocation.academic_year],['Allocated',format(new Date(allocation.createdAt),'dd MMM yyyy')],['Active',allocation.active?'Yes':'No']].map(([l,v])=><div key={l} className="bg-slate-50 rounded-xl p-4"><p className="text-xs text-gray-400 mb-1">{l}</p><p className="text-sm font-semibold">{v||'Not provided'}</p></div>)}</div>
          :<div className="text-center py-12"><BedDouble size={36} className="mx-auto text-gray-200 mb-3"/><p className="text-gray-400 mb-4">No room allocated</p><button onClick={()=>setShowAllocate(true)} className="btn-primary mx-auto"><Plus size={15}/> Allocate Room</button></div>
        )}

        {/* Parents */}
        {tab==='Parents'&&(
          <div className="space-y-3">
            <div className="flex justify-end"><button onClick={()=>setShowAddParent(true)} className="btn-secondary text-xs"><Plus size={13}/> Add Parent</button></div>
            {parents.length===0&&<p className="text-gray-400 text-center py-8">No parents added</p>}
            {parents.map(p=>(
              <div key={p._id} className="bg-slate-50 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[['Name',p.name],['Relation',p.relation],['Phone',p.phone],['Email',p.email||'Not provided']].map(([l,v])=><div key={l}><p className="text-xs text-gray-400">{l}</p><p className="text-sm font-semibold capitalize">{v}</p></div>)}
              </div>
            ))}
          </div>
        )}

        {/* Emergency */}
        {tab==='Emergency'&&(
          <div className="space-y-3">
            <div className="flex justify-end"><button onClick={()=>setShowAddEmerg(true)} className="btn-secondary text-xs"><Plus size={13}/> Add Contact</button></div>
            {emergency.length===0&&<p className="text-gray-400 text-center py-8">No emergency contacts</p>}
            {emergency.map(c=>(
              <div key={c._id} className="flex items-center justify-between bg-red-50 rounded-xl p-4">
                <div className="grid grid-cols-3 gap-4 flex-1">
                  {[['Name',c.name],['Relation',c.relation||'Not provided'],['Phone',c.phone]].map(([l,v])=><div key={l}><p className="text-xs text-gray-400">{l}</p><p className="text-sm font-semibold">{v}</p></div>)}
                </div>
                <button onClick={()=>handleDeleteEmerg(c._id)} className="ml-3 text-red-400 hover:text-red-600"><Trash2 size={15}/></button>
              </div>
            ))}
          </div>
        )}

        {/* Medical */}
        {tab==='Medical'&&(
          <div className="space-y-4">
            <div className="flex justify-end"><button onClick={()=>setShowEditMed(true)} className="btn-secondary text-xs">{medical?'Edit Medical':'Add Medical'}</button></div>
            {medical?<div className="grid grid-cols-1 sm:grid-cols-2 gap-5">{[['Conditions',medical.condition_summary],['Allergies',(medical.allergies||[]).join(', ')],['Medications',(medical.medications||[]).join(', ')],['Insurance No.',medical.insurance_no],['Doctor',medical.doctor_name],['Doctor Phone',medical.doctor_phone]].map(([l,v])=><div key={l}><p className="text-xs text-gray-400 uppercase tracking-wider mb-1">{l}</p><p className="text-sm text-gray-800">{v||<span className="text-gray-300">Not provided</span>}</p></div>)}</div>
            :<p className="text-gray-400 text-center py-8">No medical records</p>}
          </div>
        )}

        {/* Disciplinary */}
        {tab==='Disciplinary'&&(
          <div className="space-y-3">
            <div className="flex justify-end"><button onClick={()=>setShowAddDisc(true)} className="btn-secondary text-xs"><Plus size={13}/> Add Record</button></div>
            {disciplinary.length===0&&<p className="text-gray-400 text-center py-8">No disciplinary records</p>}
            {disciplinary.map(d=>(
              <div key={d._id} className="p-4 bg-red-50 rounded-xl border border-red-100">
                <div className="flex items-start justify-between">
                  <div><p className="text-sm font-semibold text-gray-800">{d.description}</p><p className="text-xs text-gray-400 mt-1">{format(new Date(d.date_of_incident),'dd MMM yyyy')}{d.action_taken&&` · ${d.action_taken}`}</p></div>
                  <StatusBadge status={d.severity}/>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Documents */}
        {tab==='Documents'&&(
          <div className="space-y-3">
            <div className="flex justify-end"><button onClick={()=>setShowUploadDoc(true)} className="btn-secondary text-xs"><Upload size={13}/> Upload Document</button></div>
            {docs.length===0&&<p className="text-gray-400 text-center py-8">No documents uploaded</p>}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {docs.map(d=>(
                <DocumentDownload key={d._id} file={d} />
              ))}
            </div>
          </div>
        )}

        {/* QR Code */}
        {tab==='QR Code'&&(
          <div className="flex flex-col items-center py-8 gap-4">
            {student.qr_code?(
              <>
                <div className="p-3 bg-white rounded-2xl shadow border-4 border-slate-100"><img src={student.qr_code} alt="QR" className="w-52 h-52"/></div>
                <div className="text-center"><p className="font-bold text-gray-800 text-lg">{student.reg_no}</p><p className="text-sm text-gray-500 mt-1">Student Identity QR</p><p className="text-xs text-gray-400 mt-0.5">Used for leave pass gate verification</p></div>
                <a href={student.qr_code} download={`${student.reg_no}_qr.png`} className="btn-secondary"><QrCode size={15}/> Download QR</a>
              </>
            ):<p className="text-gray-400">QR not generated</p>}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={showResetConfirm}
        onClose={() => setShowResetConfirm(false)}
        onConfirm={handleResetPassword}
        title="Reset student password"
        message={`Generate a new one-time temporary password for ${user?.name || student.reg_no}? Existing sessions for this student will be signed out immediately.`}
        confirmLabel={resetting ? 'Resetting...' : 'Reset password'}
        danger
      />

      <Modal open={!!resetResult} onClose={() => setResetResult(null)} title="Temporary password ready" size="sm">
        {resetResult && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700">
              Share this one-time password with <strong>{user?.name || resetResult.reg_no}</strong> privately. It will not be shown again after closing this dialog.
            </p>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
              <code className="text-base font-bold tracking-wide text-slate-900 select-all">{resetResult.temporary_password}</code>
              <button type="button" className="btn-secondary py-1.5 px-3 text-xs"
                onClick={async () => {
                  try { await navigator.clipboard.writeText(resetResult.temporary_password); toast.success('Copied'); }
                  catch { toast.error('Select and copy the password manually'); }
                }}>
                <Copy size={13} aria-hidden="true" /> Copy
              </button>
            </div>
            <p className="text-xs text-slate-600">The student will be asked to change this password after signing in.</p>
            <div className="flex justify-end">
              <button type="button" onClick={() => setResetResult(null)} className="btn-primary">Done</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Allocate Modal */}
      <Modal open={showAllocate} onClose={()=>setShowAllocate(false)} title="Allocate Room" size="md">
        <div className="space-y-4">
          <FormField label="Hostel" required><select className="input" value={allocForm.hostel_id} onChange={e=>setAllocForm(f=>({...f,hostel_id:e.target.value,room_id:'',bed_id:''}))}><option value="">Select</option>{hostels.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}</select></FormField>
          <FormField label="Room" required><select className="input" value={allocForm.room_id} onChange={e=>setAllocForm(f=>({...f,room_id:e.target.value,bed_id:''}))}><option value="">Select</option>{rooms.map(r=><option key={r._id} value={r._id}>Room {r.room_number} ({r.capacity-r.occupied} free)</option>)}</select></FormField>
          <FormField label="Bed"><select className="input" value={allocForm.bed_id} onChange={e=>setAllocForm(f=>({...f,bed_id:e.target.value}))}><option value="">Select Bed</option>{beds.map(b=><option key={b._id} value={b._id}>Bed {b.bed_label}</option>)}</select></FormField>
          <FormField label="Academic Year">
            <select className="input" value={allocForm.academic_year} onChange={e=>setAllocForm(f=>({...f,academic_year:e.target.value}))}>
              <option value="">Select Academic Year</option>
              {withCurrent(ACADEMIC_YEARS, allocForm.academic_year).map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </FormField>
          <div className="flex justify-end gap-3"><button onClick={()=>setShowAllocate(false)} className="btn-secondary">Cancel</button><button onClick={handleAllocate} disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<BedDouble size={15}/>} Allocate</button></div>
        </div>
      </Modal>

      {/* Checkout Modal */}
      <Modal open={showCheckout} onClose={()=>{setShowCheckout(false);setDuesWarning(null);}} title="Student Checkout" size="md">
        <div className="space-y-4">
          {duesWarning&&<div className="bg-red-50 border border-red-200 rounded-xl p-4"><p className="text-sm font-semibold text-red-800">Pending Dues: ₹{duesWarning.dues?.toLocaleString('en-IN')}</p><FormField label="Override Reason (required)"><textarea className="input mt-2" rows={2} value={checkoutForm.override_reason} onChange={e=>setCheckoutForm(f=>({...f,override_reason:e.target.value}))} placeholder="Reason to proceed despite dues..."/></FormField></div>}
          {!duesWarning&&<><div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-700">This frees the bed/room, deactivates the student account, and closes all allocations.</div><FormField label="Reason"><select className="input" value={checkoutForm.reason} onChange={e=>setCheckoutForm(f=>({...f,reason:e.target.value}))}>{['graduated','transferred','disciplinary','voluntary'].map(r=><option key={r} value={r} className="capitalize">{r}</option>)}</select></FormField><FormField label="Remarks"><textarea className="input" rows={2} value={checkoutForm.remarks} onChange={e=>setCheckoutForm(f=>({...f,remarks:e.target.value}))}/></FormField></>}
          <div className="flex justify-end gap-3"><button onClick={()=>{setShowCheckout(false);setDuesWarning(null);}} className="btn-secondary">Cancel</button><button onClick={()=>handleCheckout(!!duesWarning)} disabled={saving||(duesWarning&&!checkoutForm.override_reason)} className="btn-danger">{saving?<Spinner size="sm"/>:<LogOut size={15}/>}{duesWarning?'Override & Checkout':'Confirm Checkout'}</button></div>
        </div>
      </Modal>

      {/* Add Parent Modal */}
      <Modal open={showAddParent} onClose={()=>setShowAddParent(false)} title="Add Parent / Guardian" size="sm">
        <form onSubmit={handleAddParent} className="space-y-4">
          <FormField label="Name" required><input className="input" required value={parentForm.name} onChange={e=>setParentForm(f=>({...f,name:e.target.value}))}/></FormField>
          <FormField label="Relation"><select className="input" value={parentForm.relation} onChange={e=>setParentForm(f=>({...f,relation:e.target.value}))}><option value="father">Father</option><option value="mother">Mother</option><option value="guardian">Guardian</option></select></FormField>
          <FormField label="Phone" required><input className="input" required value={parentForm.phone} onChange={e=>setParentForm(f=>({...f,phone:e.target.value}))}/></FormField>
          <FormField label="Email"><input className="input" type="email" value={parentForm.email} onChange={e=>setParentForm(f=>({...f,email:e.target.value}))}/></FormField>
          <div className="flex justify-end gap-3"><button type="button" onClick={()=>setShowAddParent(false)} className="btn-secondary">Cancel</button><button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<Plus size={15}/>} Add</button></div>
        </form>
      </Modal>

      {/* Add Emergency Contact */}
      <Modal open={showAddEmerg} onClose={()=>setShowAddEmerg(false)} title="Add Emergency Contact" size="sm">
        <form onSubmit={handleAddEmerg} className="space-y-4">
          <FormField label="Name" required><input className="input" required value={emergForm.name} onChange={e=>setEmergForm(f=>({...f,name:e.target.value}))}/></FormField>
          <FormField label="Relation">
            <select className="input" value={emergForm.relation} onChange={e=>setEmergForm(f=>({...f,relation:e.target.value}))}>
              <option value="">Select Relation</option>
              {withCurrent(EMERGENCY_RELATIONS, emergForm.relation).map(r=><option key={r} value={r} className="capitalize">{r.replace('_',' ')}</option>)}
            </select>
          </FormField>
          <FormField label="Phone" required><input className="input" required value={emergForm.phone} onChange={e=>setEmergForm(f=>({...f,phone:e.target.value}))}/></FormField>
          <div className="flex justify-end gap-3"><button type="button" onClick={()=>setShowAddEmerg(false)} className="btn-secondary">Cancel</button><button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<Plus size={15}/>} Add</button></div>
        </form>
      </Modal>

      {/* Add Disciplinary */}
      <Modal open={showAddDisc} onClose={()=>setShowAddDisc(false)} title="Add Disciplinary Record" size="sm">
        <form onSubmit={handleAddDisc} className="space-y-4">
          <FormField label="Date of Incident" required><input className="input" type="date" required value={discForm.date_of_incident} onChange={e=>setDiscForm(f=>({...f,date_of_incident:e.target.value}))}/></FormField>
          <FormField label="Description" required><textarea className="input" rows={3} required value={discForm.description} onChange={e=>setDiscForm(f=>({...f,description:e.target.value}))}/></FormField>
          <FormField label="Severity"><select className="input" value={discForm.severity} onChange={e=>setDiscForm(f=>({...f,severity:e.target.value}))}>{['low','medium','high','critical'].map(s=><option key={s} value={s} className="capitalize">{s}</option>)}</select></FormField>
          <FormField label="Action Taken">
            <select className="input" value={discForm.action_taken} onChange={e=>setDiscForm(f=>({...f,action_taken:e.target.value}))}>
              <option value="">Select Action</option>
              {withCurrent(DISCIPLINARY_ACTIONS, discForm.action_taken).map(a=><option key={a} value={a} className="capitalize">{a.replace('_',' ')}</option>)}
            </select>
          </FormField>
          <div className="flex justify-end gap-3"><button type="button" onClick={()=>setShowAddDisc(false)} className="btn-secondary">Cancel</button><button type="submit" disabled={saving} className="btn-danger">{saving?<Spinner size="sm"/>:<Plus size={15}/>} Add Record</button></div>
        </form>
      </Modal>

      {/* Edit Medical */}
      <Modal open={showEditMed} onClose={()=>setShowEditMed(false)} title="Medical Information" size="md">
        <form onSubmit={handleUpdateMed} className="space-y-4">
          <FormField label="Conditions / Summary"><textarea className="input" rows={3} value={medForm.condition_summary} onChange={e=>setMedForm(f=>({...f,condition_summary:e.target.value}))} placeholder="Any known conditions..."/></FormField>
          <FormField label="Allergies (comma-separated)"><input className="input" value={medForm.allergies} onChange={e=>setMedForm(f=>({...f,allergies:e.target.value}))} placeholder="Penicillin, Peanuts..."/></FormField>
          <FormField label="Medications (comma-separated)"><input className="input" value={medForm.medications} onChange={e=>setMedForm(f=>({...f,medications:e.target.value}))}/></FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Doctor Name"><input className="input" value={medForm.doctor_name} onChange={e=>setMedForm(f=>({...f,doctor_name:e.target.value}))}/></FormField>
            <FormField label="Doctor Phone"><input className="input" value={medForm.doctor_phone} onChange={e=>setMedForm(f=>({...f,doctor_phone:e.target.value}))}/></FormField>
          </div>
          <FormField label="Insurance No."><input className="input" value={medForm.insurance_no} onChange={e=>setMedForm(f=>({...f,insurance_no:e.target.value}))}/></FormField>
          <div className="flex justify-end gap-3"><button type="button" onClick={()=>setShowEditMed(false)} className="btn-secondary">Cancel</button><button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:null} Save Medical</button></div>
        </form>
      </Modal>

      {/* Upload Doc */}
      <Modal open={showUploadDoc} onClose={()=>setShowUploadDoc(false)} title="Upload Document" size="sm">
        <form onSubmit={handleUploadDoc} className="space-y-4">
          <FormField label="Document Type"><select className="input" value={docForm.doc_type} onChange={e=>setDocForm(f=>({...f,doc_type:e.target.value}))}>{['aadhaar','photo','transfer_cert','medical_cert','address_proof','other'].map(t=><option key={t} value={t} className="capitalize">{t.replace('_',' ')}</option>)}</select></FormField>
          <FormField label="File" required>
            <div className="border-2 border-dashed border-slate-200 rounded-xl p-4 text-center cursor-pointer hover:border-primary-400" onClick={()=>fileRef.current?.click()}>
              {docForm.file?<p className="text-sm font-semibold text-primary-600">{docForm.file.name}</p>:<p className="text-sm text-gray-400">Click to choose file</p>}
              <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.pdf,.doc,.docx" className="hidden" onChange={e=>setDocForm(f=>({...f,file:e.target.files[0]}))}/>
            </div>
          </FormField>
          <div className="flex justify-end gap-3"><button type="button" onClick={()=>setShowUploadDoc(false)} className="btn-secondary">Cancel</button><button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<Upload size={15}/>} Upload</button></div>
        </form>
      </Modal>

      {/* Edit Profile Modal */}
      <Modal open={showEditProfile} onClose={()=>setShowEditProfile(false)} title="Edit Student Profile" size="md">
        <form onSubmit={async(e)=>{ e.preventDefault(); setSaving(true); try{ await studentAPI.update(id, profileEditForm); toast.success('Profile updated'); setShowEditProfile(false); fetchStudent(); }catch(err){toast.error(err.response?.data?.message||'Failed');}finally{setSaving(false); }}} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Phone"><input className="input" value={profileEditForm.phone||''} onChange={e=>setProfileEditForm(f=>({...f,phone:e.target.value}))}/></FormField>
            <FormField label="Blood Group"><select className="input" value={profileEditForm.blood_group||''} onChange={e=>setProfileEditForm(f=>({...f,blood_group:e.target.value}))}><option value="">Select blood group</option>{withCurrent(BLOOD_GROUPS, profileEditForm.blood_group).map(b=><option key={b} value={b}>{b}</option>)}</select></FormField>
            <FormField label="Course">
              <select className="input" value={profileEditForm.course||''} onChange={e=>setProfileEditForm(f=>({...f,course:e.target.value}))}>
                <option value="">Select Course</option>
                {withCurrent(COURSES, profileEditForm.course).map(c=><option key={c} value={c}>{c}</option>)}
              </select>
            </FormField>
            <FormField label="Department">
              <select className="input" value={profileEditForm.department||''} onChange={e=>setProfileEditForm(f=>({...f,department:e.target.value}))}>
                <option value="">Select Department</option>
                {withCurrent(DEPARTMENTS, profileEditForm.department).map(d=><option key={d} value={d}>{d}</option>)}
              </select>
            </FormField>
            <FormField label="Year">
              <select className="input" value={profileEditForm.year||''} onChange={e=>setProfileEditForm(f=>({...f,year:e.target.value}))}>
                <option value="">Select Year</option>
                {withCurrent(STUDY_YEARS, profileEditForm.year).map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </FormField>
            <FormField label="City"><input className="input" value={profileEditForm.city||''} onChange={e=>setProfileEditForm(f=>({...f,city:e.target.value}))}/></FormField>
            <FormField label="State">
              <select className="input" value={profileEditForm.state||''} onChange={e=>setProfileEditForm(f=>({...f,state:e.target.value}))}>
                <option value="">Select State</option>
                {withCurrent(STATES, profileEditForm.state).map(s=><option key={s} value={s}>{s}</option>)}
              </select>
            </FormField>
            <FormField label="Pincode"><input className="input" value={profileEditForm.pincode||''} onChange={e=>setProfileEditForm(f=>({...f,pincode:e.target.value}))}/></FormField>
          </div>
          <FormField label="Address"><input className="input" value={profileEditForm.address||''} onChange={e=>setProfileEditForm(f=>({...f,address:e.target.value}))}/></FormField>
          <div className="flex justify-end gap-3"><button type="button" onClick={()=>setShowEditProfile(false)} className="btn-secondary">Cancel</button><button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:null} Save Changes</button></div>
        </form>
      </Modal>

    </div>
  );
}
