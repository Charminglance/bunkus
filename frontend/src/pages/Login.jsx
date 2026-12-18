import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';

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
      <div className="hidden lg:flex lg:w-[46%] bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 flex-col justify-center px-12 xl:px-24 text-white">
        <div className="flex items-center gap-3 mb-14">
          <img src="/hostelos-mark.png" alt="" width="48" height="48" />
          <span className="text-xl font-bold tracking-tight">HostelOS</span>
        </div>
        <p className="max-w-md text-5xl xl:text-6xl font-bold leading-[1.08] tracking-tight">Campus residence management</p>
        <p className="mt-6 max-w-sm text-lg leading-relaxed text-slate-300">
          Manage rooms, attendance, meals, fees, and student requests in one place.
        </p>
      </div>

      <main className="flex-1 flex flex-col justify-center items-center p-6 lg:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2 mb-8 justify-center">
            <img src="/hostelos-mark.png" alt="" width="40" height="40" />
            <span className="text-xl text-slate-900 font-bold tracking-tight">HostelOS</span>
          </div>

          <div className="card p-6 sm:p-8 shadow-lg animate-slide-in">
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
