import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../api';
import toast from 'react-hot-toast';
import { ArrowRight, BedDouble, Eye, EyeOff, Lock, Mail, PlaneTakeoff } from 'lucide-react';
import SignInCampus from '../components/common/SignInCampus';
import InstallAppButton from '../components/common/InstallAppButton';
import './Login.css';

const SignInParticles = lazy(() => import('../components/effects/SignInParticles'));

function SignInVisual() {
  return (
    <section className="sign-in-visual" aria-labelledby="sign-in-visual-title">
      <div className="sign-in-visual-copy">
        <h2 id="sign-in-visual-title">Campus living,<br /> better connected.</h2>
        <p>Manage rooms, leave requests and daily hostel operations in one place.</p>
      </div>
      <div className="sign-in-stage" aria-hidden="true">
        <div className="sign-in-platform"><span /></div>
        <SignInCampus />
        <div className="sign-in-preview sign-in-preview--room">
          <BedDouble size={20} />
          <span><strong>Room allocation</strong><small>Room &amp; bed details</small></span>
        </div>
        <div className="sign-in-preview sign-in-preview--leave">
          <PlaneTakeoff size={19} />
          <span><strong>Leave requests</strong><small>Approval status</small></span>
        </div>
      </div>
    </section>
  );
}

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [portal, setPortal] = useState({ status: 'loading' });

  useEffect(() => {
    let active = true;
    authAPI.portal()
      .then(({ data }) => {
        if (active) setPortal({ status: 'ready', college: data.data });
      })
      .catch(error => {
        if (!active) return;
        const unavailable = error.response?.data?.code === 'COLLEGE_PORTAL_NOT_FOUND';
        setPortal({ status: unavailable ? 'unavailable' : 'error' });
      });

    return () => { active = false; };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || portal.status !== 'ready') return;
    setLoading(true);
    try {
      await login(form.email, form.password);
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid credentials');
    } finally { setLoading(false); }
  };

  return (
    <div className="sign-in-page">
      <Suspense fallback={null}><SignInParticles /></Suspense>
      <main className="sign-in-shell">
        <div className="sign-in-form-side">
          <div className="sign-in-brand">
            <img src="/bunkus-mark.png" alt="" width="40" height="40" />
            <span>Bunkus</span>
          </div>
          <div className="sign-in-form">
            <h1>{portal.status === 'unavailable' ? 'College portal unavailable' : 'Sign in to Bunkus'}</h1>
            {portal.status === 'unavailable' ? (
              <>
                <p>Check your college’s sign-in address.</p>
                <a href="https://bunkus.app/login" className="sign-in-portal-link">Go to Bunkus</a>
              </>
            ) : portal.status === 'error' ? (
              <>
                <p>We couldn’t load sign-in. Reload the page to try again.</p>
                <button type="button" className="sign-in-portal-link" onClick={() => window.location.reload()}>Reload page</button>
              </>
            ) : (
              <>
                <p>{portal.college?.name || 'Access your hostel account.'}</p>
                <form onSubmit={handleSubmit} aria-busy={loading || portal.status === 'loading'}>
                  <div>
                    <label className="label" htmlFor="login-email">Email or admission number</label>
                    <div className="relative">
                      <Mail size={18} className="sign-in-field-icon" aria-hidden="true" />
                      <input id="login-email" className="input" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required placeholder="Email or admission number"
                        value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
                    </div>
                  </div>
                  <div>
                    <label className="label" htmlFor="login-password">Password</label>
                    <div className="relative">
                      <Lock size={18} className="sign-in-field-icon" aria-hidden="true" />
                      <input id="login-password" className="input sign-in-password" type={showPw ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} required
                        value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
                      <button type="button" aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw(!showPw)} className="sign-in-password-toggle">
                        {showPw ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                      </button>
                    </div>
                  </div>
                  <button type="submit" disabled={loading || portal.status !== 'ready'} className="btn-primary sign-in-submit">
                    {loading ? (
                      <span className="flex items-center gap-2">
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                        </svg>Signing in...
                      </span>
                    ) : <>Sign in <ArrowRight size={16} aria-hidden="true" /></>}
                  </button>
                </form>
                <InstallAppButton className="btn-secondary mt-4 w-fit" />
              </>
            )}
          </div>
        </div>
        <SignInVisual />
      </main>
    </div>
  );
}
