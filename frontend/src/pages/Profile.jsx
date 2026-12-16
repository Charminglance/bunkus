// Profile.jsx
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../api';
import { PageHeader, FormField, Spinner } from '../components/common/UI';
import { User2, Lock, Save } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Profile() {
  const { user } = useAuth();
  const [profileForm, setProfileForm] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  const ROLE_LABELS = {
    super_admin: 'Super Admin', college_admin: 'College Admin',
    warden: 'Warden', student: 'Student', parent: 'Parent', security_guard: 'Security Guard'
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
    <div className="animate-fade-in space-y-5 max-w-2xl mx-auto">
      <PageHeader title="My Profile" subtitle="Manage your account settings" />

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
      </div>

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
