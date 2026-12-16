import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { Eye, EyeOff, Building2, Lock, Mail, Shield } from 'lucide-react';

const DEMO_ACCOUNTS = [
  { label: 'Super Admin',   email: 'superadmin@hostel.com',          password: 'Admin@123',   color: 'bg-violet-100 text-violet-700' },
  { label: 'College Admin', email: 'admin@mesce.ac.in',              password: 'Admin@123',   color: 'bg-blue-100 text-blue-700' },
  { label: 'Warden',        email: 'warden@mesce.ac.in',             password: 'Admin@123',   color: 'bg-pink-100 text-pink-700' },
  { label: 'Mess Admin',    email: 'mess@mesce.ac.in',               password: 'Admin@123',   color: 'bg-amber-100 text-amber-700' },
  { label: 'Security',      email: 'security@mesce.ac.in',           password: 'Admin@123',   color: 'bg-orange-100 text-orange-700' },
  { label: 'Student (Aardra S)', email: 'mescekt18133@mesce.lh',     password: 'Student@123', color: 'bg-green-100 text-green-700' },
  { label: 'Librarian',    email: 'agnes@mesce.ac.in',           password: 'Staff@123',   color: 'bg-teal-100 text-teal-700' },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(form.email, form.password);
      toast.success('Welcome back!');
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid credentials');
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-mesh flex">
      {/* Left hero panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary-700 via-primary-600 to-rose-500 flex-col justify-between p-12 text-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 left-10 w-72 h-72 rounded-full bg-white blur-3xl" />
          <div className="absolute bottom-20 right-10 w-96 h-96 rounded-full bg-white blur-3xl" />
        </div>
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-16">
            <div className="w-10 h-10 bg-white/20 backdrop-blur rounded-2xl flex items-center justify-center">
              <Shield size={22} />
            </div>
            <span className="font-display text-xl font-bold">HostelOS</span>
          </div>
          <h1 className="font-display text-5xl leading-tight mb-6">
            Hostel<br />Management<br />
            <span className="italic opacity-75">Platform</span>
          </h1>
          <p className="text-white/70 text-lg leading-relaxed max-w-sm">
            Complete multi-tenant hostel management — rooms, attendance, mess, fees, safety, and AI insights.
          </p>
        </div>
        <div className="relative z-10 grid grid-cols-2 gap-3">
          {['Multi-College', 'Reversed QR Attendance', 'Leave Pass QR', 'Meal Opt-Out', 'Outing System', 'Permanent AI Engine'].map(f => (
            <div key={f} className="bg-white/10 backdrop-blur rounded-xl px-3 py-2.5 text-sm font-medium">✓ {f}</div>
          ))}
        </div>
      </div>

      {/* Right sign-in panel */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 lg:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2 mb-8 justify-center">
            <div className="w-9 h-9 bg-primary-600 rounded-xl flex items-center justify-center">
              <Shield size={18} className="text-white" />
            </div>
            <span className="font-display text-xl text-primary-700 font-bold">HostelOS</span>
          </div>

          <div className="card shadow-xl animate-slide-in">
            <h2 className="text-2xl font-display font-bold text-gray-800 mb-1">Welcome back</h2>
            <p className="text-sm text-gray-500 mb-7">Sign in to your account</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">Email Address</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-3 text-gray-400" />
                  <input className="input pl-10" type="email" required placeholder="you@college.edu"
                    value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="label">Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-3 text-gray-400" />
                  <input className={`input pl-10 pr-10`} type={showPw ? 'text' : 'password'} required placeholder="••••••••"
                    value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
                  <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-3 text-gray-400 hover:text-gray-600">
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-3 text-base mt-2">
                {loading ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>Signing in...
                  </span>
                ) : 'Sign In →'}
              </button>
            </form>
          </div>

          {/* Demo accounts */}
          <div className="mt-4 card shadow-sm animate-slide-in">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Demo Accounts — click to fill</p>
            <div className="flex flex-wrap gap-2">
              {DEMO_ACCOUNTS.map(acc => (
                <button key={acc.label} onClick={() => setForm({ email: acc.email, password: acc.password })}
                  className={`badge ${acc.color} cursor-pointer hover:opacity-75 transition-opacity text-xs`}>
                  {acc.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-300 mt-3">All accounts pre-seeded. Run <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-600">npm run seed</code> to reset.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
