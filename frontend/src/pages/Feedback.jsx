import React, { useState, useEffect } from 'react';
import { feedbackAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Spinner, FormField } from '../components/common/UI';
import { ProfileGateNotice, useProfileGate } from '../components/common/ProfileGate';
import { Star, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { CALENDAR_YEARS } from '../constants/options';

const CATEGORIES = [
  { key:'rating_mess',        label:'Food quality',   comment:'comments_mess' },
  { key:'rating_cleanliness', label:'Cleanliness',            comment:'comments_cleanliness' },
  { key:'rating_maintenance', label:'Maintenance',            comment:'comments_maintenance' },
  { key:'rating_security',    label:'Security & Safety',      comment:null },
  { key:'rating_overall',     label:'Overall rating',   comment:null },
];

const RATING_VALUES = [1, 2, 3, 4, 5];

function RatingStars({ value }) {
  return (
    <span className="inline-flex gap-0.5 text-amber-700" aria-hidden="true">
      {RATING_VALUES.map(n => <Star key={n} size={14} fill={value >= n ? 'currentColor' : 'none'} />)}
    </span>
  );
}

function StarRating({ value, onChange, name }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-labelledby={name + '-label'}>
      {RATING_VALUES.map(n=>(
        <button key={n} type="button" onClick={()=>onChange(name,n)} onMouseEnter={()=>setHover(n)} onMouseLeave={()=>setHover(0)}
          aria-label={n === 1 ? '1 star' : n + ' stars'} aria-pressed={value === n}
          className="grid size-11 shrink-0 place-items-center rounded-md text-amber-800 hover:bg-amber-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800">
          <Star size={20} aria-hidden="true" fill={(hover || value) >= n ? 'currentColor' : 'none'} />
        </button>
      ))}
      {value>0&&<span className="text-xs text-gray-500 ml-1 self-center">{['','Poor','Fair','Good','Very Good','Excellent'][value]}</span>}
    </div>
  );
}

export default function Feedback() {
  const { user, isRole } = useAuth();
  const [form, setForm] = useState({
    month: new Date().getMonth()+1, year: new Date().getFullYear(),
    rating_mess:0, rating_cleanliness:0, rating_maintenance:0, rating_security:0, rating_overall:0,
    comments_mess:'', comments_cleanliness:'', comments_maintenance:'',
    general_feedback:'', suggestion:'', is_anonymous:false,
  });
  const [myFeedbacks, setMyFeedbacks] = useState([]);
  const [allFeedbacks, setAllFeedbacks] = useState([]);
  const [averages, setAverages] = useState(null);
  const [saving, setSaving]   = useState(false);
  const { blocked, canProceed, handleProfileError } = useProfileGate();
  const [tab, setTab]         = useState(isRole('student') ? 'submit' : 'view');

  const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];

  useEffect(()=>{
    if (isRole('student')) feedbackAPI.my().then(r=>setMyFeedbacks(r.data.data)).catch(()=>{});
    if (isRole('warden','college_admin','super_admin')) {
      feedbackAPI.all({ month:form.month, year:form.year }).then(r=>{ setAllFeedbacks(r.data.data); setAverages(r.data.averages); }).catch(()=>{});
    }
  },[form.month, form.year]);

  const setRating = (k,v) => setForm(f=>({...f,[k]:v}));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canProceed()) return;
    if (!form.rating_overall) return toast.error('Please rate overall satisfaction');
    setSaving(true);
    try {
      await feedbackAPI.submit(form);
      toast.success('Feedback submitted');
      feedbackAPI.my().then(r=>setMyFeedbacks(r.data.data));
    } catch(err) { if (!handleProfileError(err)) toast.error(err.response?.data?.message||'Failed'); }
    finally { setSaving(false); }
  };

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Hostel Feedback" subtitle="Rate your hostel experience monthly"/>

      <div className="flex flex-wrap gap-1.5 bg-white rounded-2xl p-1.5 border border-slate-100 w-fit">
        {isRole('student')&&<button aria-pressed={tab === 'submit'} onClick={() => { if (canProceed()) setTab('submit'); }} className={`whitespace-nowrap px-3 py-2 rounded-md text-sm font-medium transition-colors ${tab==='submit'?'btn-selected':'text-slate-700 hover:bg-slate-50'}`}>Give feedback</button>}
        {isRole('student')&&<button aria-pressed={tab === 'my'} onClick={()=>setTab('my')} className={`whitespace-nowrap px-3 py-2 rounded-md text-sm font-medium transition-colors ${tab==='my'?'btn-selected':'text-slate-700 hover:bg-slate-50'}`}>My feedback</button>}
        {isRole('warden','college_admin','super_admin')&&<button onClick={()=>setTab('view')} className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${tab==='view'?'btn-selected':'text-gray-600 hover:bg-slate-50'}`}>View Feedback</button>}
      </div>

      {tab==='submit'&&(
        <div className="card max-w-2xl">
          <h3 className="font-semibold text-gray-800 mb-1">Monthly Feedback Form</h3>
          <p className="text-xs text-slate-600 mb-5">Your feedback helps us improve. Ratings are used for quality audits.</p>
          <form onSubmit={handleSubmit} noValidate={blocked} className="space-y-5">
            <ProfileGateNotice action="feedback" />
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Month">
                <select className="input" value={form.month} onChange={e=>setForm(f=>({...f,month:parseInt(e.target.value)}))}>
                  {MONTHS.map((m,i)=><option key={i} value={i+1}>{m}</option>)}
                </select>
              </FormField>
              <FormField label="Year">
                <select className="input" value={form.year} onChange={e=>setForm(f=>({...f,year:parseInt(e.target.value)}))}>
                  {CALENDAR_YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </FormField>
            </div>

            {CATEGORIES.map(cat=>(
              <div key={cat.key} className="space-y-2 border-t border-slate-200 pt-3">
                <p id={cat.key + '-label'} className="text-sm font-semibold text-slate-700">{cat.label}</p>
                <StarRating value={form[cat.key]} onChange={setRating} name={cat.key}/>
                {cat.comment && form[cat.key]>0 && form[cat.key]<=3 && (
                  <textarea className="input text-xs" rows={2} placeholder="Tell us what needs improvement..."
                    value={form[cat.comment]} onChange={e=>setForm(f=>({...f,[cat.comment]:e.target.value}))}/>
                )}
              </div>
            ))}

            <FormField label="General Feedback (optional)">
              <textarea className="input" rows={3} placeholder="Any other comments about the hostel..."
                value={form.general_feedback} onChange={e=>setForm(f=>({...f,general_feedback:e.target.value}))}/>
            </FormField>
            <FormField label="Suggestions (optional)">
              <textarea className="input" rows={2} placeholder="Any suggestions for improvement..."
                value={form.suggestion} onChange={e=>setForm(f=>({...f,suggestion:e.target.value}))}/>
            </FormField>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.is_anonymous} onChange={e=>setForm(f=>({...f,is_anonymous:e.target.checked}))} className="rounded"/>
              <span className="text-sm text-gray-600">Submit anonymously</span>
            </label>
            <button type="submit" disabled={saving} className="btn-primary w-full justify-center">
              {saving?<Spinner size="sm"/>:<Send size={15} aria-hidden="true"/>} Submit feedback
            </button>
          </form>
        </div>
      )}

      {tab==='my'&&(
        <div className="space-y-3">
          {myFeedbacks.length===0&&<div className="card text-center py-10 text-gray-400">No feedback submitted yet</div>}
          {myFeedbacks.map(fb=>(
            <div key={fb._id} className="card">
              <p className="font-semibold mb-3">{MONTHS[fb.month-1]} {fb.year}</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {CATEGORIES.map(cat=>(
                  <div key={cat.key} className="text-center">
                    <p className="text-xs text-gray-400 mb-1">{cat.label.split(' ').slice(1).join(' ')}</p>
                    <RatingStars value={fb[cat.key] || 0} />
                    <p className="text-xs text-gray-500">{fb[cat.key] ? `${fb[cat.key]}/5` : 'Not rated'}</p>
                  </div>
                ))}
              </div>
              {fb.general_feedback&&<p className="text-xs text-gray-500 mt-3 italic">"{fb.general_feedback}"</p>}
            </div>
          ))}
        </div>
      )}

      {tab==='view'&&(
        <div className="space-y-4">
          <div className="card flex gap-3">
            <select className="input max-w-[140px]" value={form.month} onChange={e=>setForm(f=>({...f,month:parseInt(e.target.value)}))}>
              {MONTHS.map((m,i)=><option key={i} value={i+1}>{m}</option>)}
            </select>
            <select className="input max-w-[110px]" value={form.year} onChange={e=>setForm(f=>({...f,year:parseInt(e.target.value)}))}>
              {CALENDAR_YEARS.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          {averages&&averages.count>0&&(
            <div className="card">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Average ratings for {MONTHS[form.month-1]} {form.year} ({averages.count} responses)</h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                {[['Mess',averages.avg_mess],['Cleanliness',averages.avg_cleanliness],['Maintenance',averages.avg_maintenance],['Security',averages.avg_security],['Overall',averages.avg_overall]].map(([l,v])=>(
                  <div key={l} className="text-center bg-yellow-50 rounded-xl p-3">
                    <p className="text-2xl font-bold text-yellow-600">{v?.toFixed(1) ?? 'Not rated'}</p>
                    <p className="text-xs text-gray-500 mt-1">{l}</p>
                    <RatingStars value={Math.round(v || 0)} />
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-2">
            {allFeedbacks.filter(f=>f.general_feedback||f.suggestion).map(fb=>(
              <div key={fb._id} className="card">
                <p className="text-xs font-semibold text-gray-600">{fb.is_anonymous?'Anonymous':fb.student_id?.user_id?.name}</p>
                {fb.general_feedback&&<p className="text-sm text-gray-700 mt-1">"{fb.general_feedback}"</p>}
                {fb.suggestion&&<p className="text-xs text-primary-600 mt-1">{fb.suggestion}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
