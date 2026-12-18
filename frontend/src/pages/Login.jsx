import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { ArrowRight, Eye, EyeOff, Lock, Mail, Pause, Play } from 'lucide-react';
import SignInCampus from '../components/common/SignInCampus';
import './Login.css';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [motionPaused, setMotionPaused] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(form.email, form.password);
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid credentials');
    } finally { setLoading(false); }
  };

  return (
    <div className="flex min-h-screen flex-col bg-mesh lg:flex-row">
      <div className="sign-in-panel text-white" data-paused={motionPaused}>
        <div className="sign-in-copy">
          <div className="sign-in-brand flex items-center gap-3">
            <img src="/hostelos-mark.png" alt="" width="48" height="48" />
            <span className="text-xl font-bold tracking-tight">HostelOS</span>
          </div>
          <div className="hidden lg:block">
            <p className="max-w-md text-[clamp(2.5rem,4.15vw,4rem)] font-bold leading-[1.08] tracking-tight">Campus residence management</p>
            <p className="mt-4 max-w-sm text-base leading-relaxed text-blue-100">
              Sign in to manage hostel records or access student services.
            </p>
          </div>
        </div>
        <SignInCampus />
        <button type="button" className="sign-in-motion" onClick={() => setMotionPaused(paused => !paused)}
          aria-label={motionPaused ? 'Play sign-in animation' : 'Pause sign-in animation'}
          title={motionPaused ? 'Play animation' : 'Pause animation'}>
          {motionPaused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
        </button>
      </div>

      <main className="flex min-w-0 flex-1 flex-col items-center p-5 pt-8 sm:p-8 lg:justify-center lg:p-12">
        <div className="w-full max-w-md">
          <div className="card p-6 sm:p-8 shadow-lg">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mb-7">Sign in to HostelOS</h1>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label" htmlFor="login-email">Email address</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-3 text-gray-400" />
                  <input id="login-email" className="input pl-10" type="email" autoComplete="username" required placeholder="you@college.edu"
                    value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="login-password">Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-3 text-gray-400" />
                  <input id="login-password" className="input pl-10 pr-10" type={showPw ? 'text' : 'password'} autoComplete="current-password" required
                    value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
                  <button type="button" aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw(!showPw)} className="absolute right-3 top-3 text-gray-500 hover:text-gray-700">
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
                ) : <>Sign in <ArrowRight size={16} aria-hidden="true" /></>}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
