import React, { useState, useEffect } from 'react';
import { feedbackAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Spinner, FormField } from '../components/common/UI';
import { ProfileGateNotice, isProfileBlocked } from '../components/common/ProfileGate';
import { Star, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { CALENDAR_YEARS } from '../constants/options';

const CATEGORIES = [
  { key:'rating_mess',        label:'🍽️ Mess / Food Quality',   comment:'comments_mess' },
  { key:'rating_cleanliness', label:'🧹 Cleanliness',            comment:'comments_cleanliness' },
  { key:'rating_maintenance', label:'🔧 Maintenance',            comment:'comments_maintenance' },
  { key:'rating_security',    label:'🛡️ Security & Safety',      comment:null },
  { key:'rating_overall',     label:'⭐ Overall Satisfaction',   comment:null },
];

function StarRating({ value, onChange, name }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex gap-1">
      {[1,2,3,4,5].map(n=>(
        <button key={n} type="button" onClick={()=>onChange(name,n)} onMouseEnter={()=>setHover(n)} onMouseLeave={()=>setHover(0)}
          className={`text-2xl transition-transform hover:scale-110 ${(hover||value)>=n?'text-yellow-400':'text-gray-200'}`}>
          ★
        </button>
      ))}
      {value>0&&<span className="text-xs text-gray-500 ml-1 self-center">{['','Poor','Fair','Good','Very Good','Excellent'][value]}</span>}
    </div>
  );
}

export default function Feedback() {
  const { user, isRole, profileCompletion } = useAuth();
  const blocked = isProfileBlocked(user, profileCompletion);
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
    if (blocked) return toast.error(`Complete your profile (${profileCompletion.percentage}%) first`);
    if (!form.rating_overall) return toast.error('Please rate overall satisfaction');
    setSaving(true);
    try {
      await feedbackAPI.submit(form);
      toast.success('Thank you for your feedback!');
      feedbackAPI.my().then(r=>setMyFeedbacks(r.data.data));
    } catch(err) { toast.error(err.response?.data?.message||'Failed'); }
    finally { setSaving(false); }
  };

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Hostel Feedback" subtitle="Rate your hostel experience monthly"/>

      <div className="flex gap-1.5 bg-white rounded-2xl p-1.5 border border-purple-100 w-fit">
        {isRole('student')&&<button onClick={()=>setTab('submit')} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${tab==='submit'?'bg-primary-600 text-white':'text-gray-600 hover:bg-purple-50'}`}>Submit Feedback</button>}
        {isRole('student')&&<button onClick={()=>setTab('my')} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${tab==='my'?'bg-primary-600 text-white':'text-gray-600 hover:bg-purple-50'}`}>My Feedback</button>}
        {isRole('warden','college_admin','super_admin')&&<button onClick={()=>setTab('view')} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${tab==='view'?'bg-primary-600 text-white':'text-gray-600 hover:bg-purple-50'}`}>View Feedback</button>}
      </div>

      {tab==='submit'&&(
        <div className="card max-w-2xl">
          <h3 className="font-semibold text-gray-800 mb-1">Monthly Feedback Form</h3>
          <p className="text-xs text-gray-400 mb-5">Your feedback helps us improve. Ratings are used for quality audits.</p>
          <form onSubmit={handleSubmit} className="space-y-5">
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
              <div key={cat.key} className="p-4 bg-gray-50 rounded-xl space-y-2">
                <label className="text-sm font-semibold text-gray-700">{cat.label}</label>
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
            <button type="submit" disabled={saving || blocked} className="btn-primary w-full justify-center">
              {saving?<Spinner size="sm"/>:<Send size={15}/>} Submit Feedback for {MONTHS[form.month-1]} {form.year}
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
                    <p className="text-lg font-bold text-yellow-500">{'★'.repeat(fb[cat.key]||0)}{'☆'.repeat(5-(fb[cat.key]||0))}</p>
                    <p className="text-xs text-gray-500">{fb[cat.key]||'—'}/5</p>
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
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Average Ratings — {MONTHS[form.month-1]} {form.year} ({averages.count} responses)</h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                {[['Mess',averages.avg_mess],['Cleanliness',averages.avg_cleanliness],['Maintenance',averages.avg_maintenance],['Security',averages.avg_security],['Overall',averages.avg_overall]].map(([l,v])=>(
                  <div key={l} className="text-center bg-yellow-50 rounded-xl p-3">
                    <p className="text-2xl font-bold text-yellow-600">{v?.toFixed(1)||'—'}</p>
                    <p className="text-xs text-gray-500 mt-1">{l}</p>
                    <div className="text-yellow-400 text-sm mt-0.5">{'★'.repeat(Math.round(v||0))}{'☆'.repeat(5-Math.round(v||0))}</div>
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
                {fb.suggestion&&<p className="text-xs text-primary-600 mt-1">💡 {fb.suggestion}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
