// Profile.jsx
import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { authAPI, studentAPI } from '../api';
import { PageHeader, FormField, Spinner } from '../components/common/UI';
import { User2, Lock, Save, CheckCircle, Circle, Plus, Upload, FileText, Users, PhoneCall } from 'lucide-react';
import toast from 'react-hot-toast';
import { STUDY_YEARS, BLOOD_GROUPS, COURSES, DEPARTMENTS, STATES, EMERGENCY_RELATIONS, withCurrent } from '../constants/options';

function CompletionCard({ completion }) {
  if (!completion) return null;
  const done = completion.percentage >= 100;
  return (
    <div className={`card border-2 ${done ? 'border-green-200 bg-green-50/50' : 'border-amber-200 bg-amber-50/50'}`}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-gray-800">Profile Completion</h3>
        <span className={`text-sm font-bold ${done ? 'text-green-600' : 'text-amber-600'}`}>{completion.percentage}%</span>
      </div>
      <div className="h-2.5 bg-white rounded-full overflow-hidden border border-gray-100">
        <div
          className={`h-full rounded-full transition-all ${done ? 'bg-green-500' : 'bg-amber-500'}`}
          style={{ width: `${completion.percentage}%` }}
        />
      </div>
      <p className="text-xs text-gray-500 mt-2">
        {done
          ? 'Your profile is complete. You can use all hostel services.'
          : 'Complete all items to unlock leave, outings, room requests, complaints and feedback.'}
      </p>
      {!done && completion.missing?.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {completion.missing.map(m => (
            <span key={m.key} className="text-[11px] bg-white border border-amber-200 text-amber-800 px-2 py-0.5 rounded-full">
              {m.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function StudentProfileSections() {
  const { refreshStudentProfile } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({});
  const [parentForm, setParentForm] = useState({ name: '', relation: 'father', phone: '', email: '' });
  const [emergForm, setEmergForm] = useState({ name: '', relation: '', phone: '' });
  const [docType, setDocType] = useState('aadhaar');
  const [docFile, setDocFile] = useState(null);
  const fileRef = useRef();

  const load = async () => {
    setLoading(true);
    const data = await refreshStudentProfile();
    if (data) {
      setProfile(data);
      setForm({
        name: data.user_id?.name || '',
        phone: data.user_id?.phone || '',
        course: data.course || '',
        department: data.department || '',
        year: data.year || '',
        blood_group: data.blood_group || '',
        dob: data.dob ? new Date(data.dob).toISOString().split('T')[0] : '',
        address: data.address || '',
        city: data.city || '',
        state: data.state || '',
        pincode: data.pincode || '',
      });
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const saveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await studentAPI.updateMe(form);
      toast.success('Profile saved!');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save profile');
    } finally { setSaving(false); }
  };

  const addParent = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await studentAPI.addMyParent(parentForm);
      toast.success('Parent added!');
      setParentForm({ name: '', relation: 'father', phone: '', email: '' });
      await load();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const addEmergency = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await studentAPI.addMyEmergency(emergForm);
      toast.success('Emergency contact added!');
      setEmergForm({ name: '', relation: '', phone: '' });
      await load();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const uploadDoc = async (e) => {
    e.preventDefault();
    if (!docFile) return toast.error('Choose a file first');
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('file', docFile);
      fd.append('doc_type', docType);
      await studentAPI.uploadMyDoc(fd);
      toast.success('Document uploaded!');
      setDocFile(null);
      if (fileRef.current) fileRef.current.value = '';
      await load();
    } catch (err) { toast.error(err.response?.data?.message || 'Upload failed'); }
    finally { setSaving(false); }
  };

  if (loading) return <div className="flex justify-center py-10"><Spinner /></div>;
  if (!profile) return <div className="card text-center py-10 text-gray-400">Student profile not found. Contact the warden.</div>;

  return (
    <>
      <CompletionCard completion={profile.completion} />

      {/* Personal + academic details */}
      <div className="card">
        <form onSubmit={saveProfile} className="space-y-4">
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><User2 size={15} /> Personal & Academic Information</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Full Name" required>
              <input className="input" required value={form.name} onChange={e => set('name', e.target.value)} />
            </FormField>
            <FormField label="Phone">
              <input className="input" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="Phone number" />
            </FormField>
            <FormField label="Reg No"><input className="input bg-gray-50 text-gray-400" disabled value={profile.reg_no || ''} /></FormField>
            <FormField label="Email"><input className="input bg-gray-50 text-gray-400" disabled value={profile.user_id?.email || ''} /></FormField>
            <FormField label="Course" required>
              <select className="input" required value={form.course} onChange={e => set('course', e.target.value)}>
                <option value="">Select Course</option>
                {withCurrent(COURSES, form.course).map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </FormField>
            <FormField label="Department" required>
              <select className="input" required value={form.department} onChange={e => set('department', e.target.value)}>
                <option value="">Select Department</option>
                {withCurrent(DEPARTMENTS, form.department).map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </FormField>
            <FormField label="Year" required>
              <select className="input" required value={form.year} onChange={e => set('year', e.target.value)}>
                <option value="">Select Year</option>
                {withCurrent(STUDY_YEARS, form.year).map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </FormField>
            <FormField label="Blood Group" required>
              <select className="input" required value={form.blood_group} onChange={e => set('blood_group', e.target.value)}>
                <option value="">Select...</option>
                {withCurrent(BLOOD_GROUPS, form.blood_group).map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </FormField>
            <FormField label="Date of Birth" required>
              <input className="input" type="date" required value={form.dob} onChange={e => set('dob', e.target.value)} />
            </FormField>
            <FormField label="Pincode" required>
              <input className="input" required value={form.pincode} onChange={e => set('pincode', e.target.value)} placeholder="6-digit pincode" />
            </FormField>
            <FormField label="City" required>
              <input className="input" required value={form.city} onChange={e => set('city', e.target.value)} />
            </FormField>
            <FormField label="State" required>
              <select className="input" required value={form.state} onChange={e => set('state', e.target.value)}>
                <option value="">Select State</option>
                {withCurrent(STATES, form.state).map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </FormField>
          </div>
          <FormField label="Address" required>
            <textarea className="input" rows={2} required value={form.address} onChange={e => set('address', e.target.value)} />
          </FormField>
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? <Spinner size="sm" /> : <Save size={15} />} Save Profile
            </button>
          </div>
        </form>
      </div>

      {/* Parents / guardians */}
      <div className="card space-y-4">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><Users size={15} /> Parent / Guardian</h3>
        {(profile.parents || []).map(p => (
          <div key={p._id} className="bg-purple-50 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
            <div><p className="text-xs text-gray-400">Name</p><p className="font-semibold">{p.name}</p></div>
            <div><p className="text-xs text-gray-400">Relation</p><p className="font-semibold capitalize">{p.relation}</p></div>
            <div><p className="text-xs text-gray-400">Phone</p><p className="font-semibold">{p.phone}</p></div>
            <div><p className="text-xs text-gray-400">Email</p><p className="font-semibold truncate">{p.email || '—'}</p></div>
          </div>
        ))}
        {(profile.parents || []).length === 0 && (
          <form onSubmit={addParent} className="space-y-3 bg-gray-50 rounded-xl p-4">
            <p className="text-xs text-gray-500">Add a parent or guardian so the hostel can contact them.</p>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Name" required><input className="input" required value={parentForm.name} onChange={e => setParentForm(f => ({ ...f, name: e.target.value }))} /></FormField>
              <FormField label="Relation">
                <select className="input" value={parentForm.relation} onChange={e => setParentForm(f => ({ ...f, relation: e.target.value }))}>
                  <option value="father">Father</option><option value="mother">Mother</option><option value="guardian">Guardian</option>
                </select>
              </FormField>
              <FormField label="Phone" required><input className="input" required value={parentForm.phone} onChange={e => setParentForm(f => ({ ...f, phone: e.target.value }))} /></FormField>
              <FormField label="Email"><input className="input" type="email" value={parentForm.email} onChange={e => setParentForm(f => ({ ...f, email: e.target.value }))} /></FormField>
            </div>
            <button type="submit" disabled={saving} className="btn-primary text-xs"><Plus size={14} /> Add Parent</button>
          </form>
        )}
      </div>

      {/* Emergency contacts */}
      <div className="card space-y-4">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><PhoneCall size={15} /> Emergency Contact</h3>
        {(profile.emergency || []).map(c => (
          <div key={c._id} className="bg-red-50 rounded-xl p-3 grid grid-cols-3 gap-2 text-sm">
            <div><p className="text-xs text-gray-400">Name</p><p className="font-semibold">{c.name}</p></div>
            <div><p className="text-xs text-gray-400">Relation</p><p className="font-semibold">{c.relation || '—'}</p></div>
            <div><p className="text-xs text-gray-400">Phone</p><p className="font-semibold">{c.phone}</p></div>
          </div>
        ))}
        {(profile.emergency || []).length === 0 && (
          <form onSubmit={addEmergency} className="space-y-3 bg-gray-50 rounded-xl p-4">
            <p className="text-xs text-gray-500">Add someone to contact in an emergency.</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField label="Name" required><input className="input" required value={emergForm.name} onChange={e => setEmergForm(f => ({ ...f, name: e.target.value }))} /></FormField>
              <FormField label="Relation">
                <select className="input" value={emergForm.relation} onChange={e => setEmergForm(f => ({ ...f, relation: e.target.value }))}>
                  <option value="">Select Relation</option>
                  {withCurrent(EMERGENCY_RELATIONS, emergForm.relation).map(r => <option key={r} value={r} className="capitalize">{r.replace('_', ' ')}</option>)}
                </select>
              </FormField>
              <FormField label="Phone" required><input className="input" required value={emergForm.phone} onChange={e => setEmergForm(f => ({ ...f, phone: e.target.value }))} /></FormField>
            </div>
            <button type="submit" disabled={saving} className="btn-primary text-xs"><Plus size={14} /> Add Contact</button>
          </form>
        )}
      </div>

      {/* Documents */}
      <div className="card space-y-4">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><FileText size={15} /> ID Document</h3>
        {(profile.docs || []).map(d => (
          <a key={d._id} href="#" onClick={async (e) => { e.preventDefault(); try { const res = await studentAPI.downloadDoc(d._id); const url = URL.createObjectURL(res.data); const a = document.createElement('a'); a.href = url; a.download = d.original_name || 'document'; a.click(); URL.revokeObjectURL(url); } catch { toast.error('Failed to download document'); } }} className="flex items-center gap-2.5 p-3 bg-purple-50 rounded-xl hover:bg-purple-100 transition-colors">
            <FileText size={16} className="text-primary-500" />
            <div className="min-w-0"><p className="text-xs font-semibold text-gray-700 capitalize">{d.doc_type?.replace('_', ' ')}</p><p className="text-xs text-gray-400 truncate">{d.original_name}</p></div>
          </a>
        ))}
        {(profile.docs || []).length === 0 && (
          <form onSubmit={uploadDoc} className="space-y-3 bg-gray-50 rounded-xl p-4">
            <p className="text-xs text-gray-500">Upload an ID document (Aadhaar, college ID, etc.).</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Document Type">
                <select className="input" value={docType} onChange={e => setDocType(e.target.value)}>
                  {['aadhaar', 'photo', 'transfer_cert', 'medical_cert', 'address_proof', 'other'].map(t => (
                    <option key={t} value={t} className="capitalize">{t.replace('_', ' ')}</option>
                  ))}
                </select>
              </FormField>
              <FormField label="File" required>
                <div className="border-2 border-dashed border-purple-200 rounded-xl p-2.5 text-center cursor-pointer hover:border-primary-400" onClick={() => fileRef.current?.click()}>
                  {docFile ? <p className="text-xs font-semibold text-primary-600">{docFile.name}</p> : <p className="text-xs text-gray-400">Click to choose file</p>}
                  <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.pdf,.doc,.docx" className="hidden" onChange={e => setDocFile(e.target.files[0])} />
                </div>
              </FormField>
            </div>
            <button type="submit" disabled={saving} className="btn-primary text-xs"><Upload size={14} /> Upload Document</button>
          </form>
        )}
      </div>
    </>
  );
}

export default function Profile() {
  const { user, isRole } = useAuth();
  const isStudent = user?.user_type === 'student';
  const [profileForm, setProfileForm] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  const ROLE_LABELS = {
    super_admin: 'Super Admin', college_admin: 'College Admin',
    warden: 'Warden', mess_admin: 'Mess Admin', staff: 'Staff', student: 'Student',
    security_guard: 'Security Guard'
  };

  const handleProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await authAPI.updateProfile(profileForm);
      toast.success('Profile updated!');
    } catch { toast.error('Failed to update'); }
    finally { setSavingProfile(false); }
  };

  const handlePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword)
      return toast.error('Passwords do not match');
    if (pwForm.newPassword.length < 6)
      return toast.error('Password must be at least 6 characters');
    setSavingPw(true);
    try {
      await authAPI.changePassword({ currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword });
      toast.success('Password changed!');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSavingPw(false); }
  };

  return (
    <div className={`animate-fade-in space-y-5 ${isStudent ? 'max-w-3xl' : 'max-w-2xl'} mx-auto`}>
      <PageHeader title="My Profile" subtitle={isStudent ? 'Complete your profile to unlock all hostel services' : 'Manage your account settings'} />

      {/* Profile card */}
      <div className="card">
        <div className="flex items-center gap-4 mb-6 pb-5 border-b border-gray-100">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-400 to-rose-400 flex items-center justify-center text-white text-2xl font-bold">
            {user?.name?.charAt(0)?.toUpperCase()}
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-800">{user?.name}</h2>
            <p className="text-sm text-gray-500">{user?.email}</p>
            <span className="badge badge-purple mt-1">{ROLE_LABELS[user?.user_type]}</span>
          </div>
        </div>

        {!isStudent && (
          <form onSubmit={handleProfile} className="space-y-4">
            <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><User2 size={15} /> Personal Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Full Name" required>
                <input className="input" required value={profileForm.name}
                  onChange={e => setProfileForm(f => ({ ...f, name: e.target.value }))} />
              </FormField>
              <FormField label="Phone">
                <input className="input" value={profileForm.phone}
                  onChange={e => setProfileForm(f => ({ ...f, phone: e.target.value }))} />
              </FormField>
              <FormField label="Email">
                <input className="input bg-gray-50 text-gray-400 cursor-not-allowed" value={user?.email} disabled />
              </FormField>
              <FormField label="Role">
                <input className="input bg-gray-50 text-gray-400 cursor-not-allowed" disabled value={ROLE_LABELS[user?.user_type] || ''} />
              </FormField>
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={savingProfile} className="btn-primary">
                {savingProfile ? <Spinner size="sm" /> : <Save size={15} />} Save Changes
              </button>
            </div>
          </form>
        )}
      </div>

      {isStudent && <StudentProfileSections />}

      {/* Change password */}
      <div className="card">
        <form onSubmit={handlePassword} className="space-y-4">
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><Lock size={15} /> Change Password</h3>
          <FormField label="Current Password" required>
            <input className="input" type="password" required value={pwForm.currentPassword}
              onChange={e => setPwForm(f => ({ ...f, currentPassword: e.target.value }))} placeholder="••••••••" />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="New Password" required>
              <input className="input" type="password" required minLength={6} value={pwForm.newPassword}
                onChange={e => setPwForm(f => ({ ...f, newPassword: e.target.value }))} placeholder="Min 6 characters" />
            </FormField>
            <FormField label="Confirm Password" required>
              <input className="input" type="password" required value={pwForm.confirmPassword}
                onChange={e => setPwForm(f => ({ ...f, confirmPassword: e.target.value }))} placeholder="Repeat password" />
            </FormField>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={savingPw} className="btn-primary">
              {savingPw ? <Spinner size="sm" /> : <Lock size={15} />} Update Password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
