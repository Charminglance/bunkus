import React, { useState, useEffect, useRef } from 'react';
import { monthlyBillAPI, hostelAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Spinner, FormField, Modal, StatusBadge } from '../components/common/UI';
import { Receipt, Upload, Download, Settings, FileSpreadsheet, Zap, Check, AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { CALENDAR_YEARS } from '../constants/options';

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ── Bill Template Config ──────────────────────────────────────────────────────
function TemplateConfig() {
  const [tpl, setTpl]     = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm]   = useState(null);

  useEffect(()=>{
    monthlyBillAPI.getTemplate().then(r=>{ setTpl(r.data.data); setForm(r.data.data); }).catch(()=>{});
  },[]);

  const save = async (e) => {
    e.preventDefault(); setSaving(true);
    try { await monthlyBillAPI.updateTemplate(form); toast.success('Template saved'); }
    catch { toast.error('Failed'); } finally { setSaving(false); }
  };

  if (!form) return <div className="flex justify-center py-10"><Spinner /></div>;
  const set = (k,v) => setForm(f=>({...f,[k]:v}));

  return (
    <form onSubmit={save} className="space-y-5">
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800">
        Configure fixed fee rates once. These are applied automatically when generating monthly bills.
        Matches the MES LH bill format: HEF, HCE, HEC, HMCH, HGCH, HTC, HRR, HSW, HELC.
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <FormField label="Mess Charge/Day (HMCH ₹/day)">
          <input className="input" type="number" value={form.HMCH_mess_charge_per_day} onChange={e=>set('HMCH_mess_charge_per_day',parseFloat(e.target.value))} />
        </FormField>
        <FormField label="Common Expense (HCE ₹)">
          <input className="input" type="number" value={form.HCE_common_expense} onChange={e=>set('HCE_common_expense',parseFloat(e.target.value))} />
        </FormField>
        <FormField label="Establishment (HEC ₹)">
          <input className="input" type="number" value={form.HEC_establishment} onChange={e=>set('HEC_establishment',parseFloat(e.target.value))} />
        </FormField>
        <FormField label="Staff Wages (HSW ₹)">
          <input className="input" type="number" value={form.HSW_staff_wages} onChange={e=>set('HSW_staff_wages',parseFloat(e.target.value))} />
        </FormField>
        <FormField label="Electricity (HELC ₹)">
          <input className="input" type="number" value={form.HELC_electricity} onChange={e=>set('HELC_electricity',parseFloat(e.target.value))} />
        </FormField>
        <FormField label="Telephone (HTC ₹)">
          <input className="input" type="number" value={form.HTC_telephone} onChange={e=>set('HTC_telephone',parseFloat(e.target.value))} />
        </FormField>
        <FormField label="Due day of the month (before fines)">
          <input className="input" type="number" min={1} max={31} value={form.last_date_without_fine} onChange={e=>set('last_date_without_fine',parseInt(e.target.value))} />
        </FormField>
        <FormField label="Last Date With Fine">
          <input className="input" type="number" min={1} max={31} value={form.last_date_with_fine} onChange={e=>set('last_date_with_fine',parseInt(e.target.value))} />
        </FormField>
      </div>

      <div>
        <p className="label">Room Rent Tiers (HRR)</p>
        <div className="space-y-2">
          {(form.room_rent_tiers||[]).map((tier,i) => (
            <div key={i} className="flex gap-3 items-center">
              <input className="input flex-1" placeholder="Label" value={tier.label} onChange={e=>{ const t=[...form.room_rent_tiers]; t[i]={...t[i],label:e.target.value}; set('room_rent_tiers',t); }} />
              <input className="input max-w-[100px]" type="number" placeholder="₹" value={tier.amount} onChange={e=>{ const t=[...form.room_rent_tiers]; t[i]={...t[i],amount:parseFloat(e.target.value)}; set('room_rent_tiers',t); }} />
              <button type="button" onClick={()=>{ const t=[...form.room_rent_tiers]; t.splice(i,1); set('room_rent_tiers',t); }} className="text-red-400 hover:text-red-600 text-sm">✕</button>
            </div>
          ))}
          <button type="button" onClick={()=>set('room_rent_tiers',[...(form.room_rent_tiers||[]),{label:'',amount:1500}])} className="btn-secondary text-xs py-1.5">+ Add Tier</button>
        </div>
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<Settings size={15}/>} Save Template</button>
      </div>
    </form>
  );
}

// ── Generate Bills ────────────────────────────────────────────────────────────
function GenerateBills({ hostels }) {
  const [month, setMonth]       = useState(new Date().getMonth() + 1);
  const [year, setYear]         = useState(new Date().getFullYear());
  const [hostelId, setHostelId] = useState('');
  const [generating, setGenerating] = useState(false);
  const [result, setResult]     = useState(null);

  const generate = async () => {
    setGenerating(true);
    try {
      const res = await monthlyBillAPI.generate({ month, year, hostel_id: hostelId||undefined });
      setResult(res.data.data);
      toast.success(res.data.message);
    } catch(err) { toast.error(err.response?.data?.message||'Failed'); }
    finally { setGenerating(false); }
  };

  return (
    <div className="space-y-5">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
        <p className="font-semibold mb-1">Auto-Generate from Attendance Records</p>
        <p>Pulls attendance from the database, applies your template rates, creates invoices and notifies all students.</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <FormField label="Month">
          <select className="input" value={month} onChange={e=>setMonth(parseInt(e.target.value))}>
            {MONTHS.map((m,i)=><option key={i} value={i+1}>{m}</option>)}
          </select>
        </FormField>
        <FormField label="Year">
          <select className="input" value={year} onChange={e=>setYear(parseInt(e.target.value))}>
            {CALENDAR_YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </FormField>
        <FormField label="Hostel (leave blank for all)">
          <select className="input" value={hostelId} onChange={e=>setHostelId(e.target.value)}>
            <option value="">All Hostels</option>
            {hostels.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}
          </select>
        </FormField>
      </div>

      <button onClick={generate} disabled={generating} className="btn-primary">
        {generating?<Spinner size="sm"/>:<Zap size={16}/>} Generate Bills for {MONTHS[month-1]} {year}
      </button>

      {result && (
        <div className="grid grid-cols-3 gap-3">
          {[['Created',result.created,'bg-green-50 text-green-700'],['Updated',result.updated,'bg-blue-50 text-blue-700'],['Skipped',result.skipped,'bg-gray-50 text-gray-600']].map(([l,v,c])=>(
            <div key={l} className={`card text-center ${c}`}><p className="text-2xl font-bold">{v}</p><p className="text-xs font-medium">{l}</p></div>
          ))}
          {result.errors?.length > 0 && (
            <div className="col-span-3 bg-red-50 rounded-xl p-3">
              <p className="text-xs font-semibold text-red-700">{result.errors.length} errors:</p>
              {result.errors.slice(0,5).map((e,i)=><p key={i} className="text-xs text-red-600">{e.student}: {e.error}</p>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Upload Excel Bill ─────────────────────────────────────────────────────────
function UploadBill() {
  const [month, setMonth]     = useState(new Date().getMonth() + 1);
  const [year, setYear]       = useState(new Date().getFullYear());
  const [file, setFile]       = useState(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult]   = useState(null);
  const fileRef = useRef();

  const upload = async () => {
    if (!file) return toast.error('Select a file');
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('month', month);
    fd.append('year', year);
    try {
      const res = await monthlyBillAPI.uploadExcel(fd);
      setResult(res.data.data);
      toast.success(res.data.message);
    } catch(err) { toast.error(err.response?.data?.message||'Upload failed'); }
    finally { setUploading(false); }
  };

  return (
    <div className="space-y-5">
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-800">
        <p className="font-semibold mb-1">Upload Monthly Bill Excel</p>
        <p>Upload an Excel file with admission numbers and attendance. Bills matching your bill PDF (like the MES LH format) are generated and students notified.</p>
      </div>

      <button onClick={()=>monthlyBillAPI.getUploadTemplate()} className="btn-secondary">
        <FileSpreadsheet size={15}/> Download Upload Template
      </button>

      <div className="grid grid-cols-2 gap-4">
        <FormField label="Month">
          <select className="input" value={month} onChange={e=>setMonth(parseInt(e.target.value))}>
            {MONTHS.map((m,i)=><option key={i} value={i+1}>{m}</option>)}
          </select>
        </FormField>
        <FormField label="Year">
          <select className="input" value={year} onChange={e=>setYear(parseInt(e.target.value))}>
            {CALENDAR_YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </FormField>
      </div>

      <div className="border-2 border-dashed border-slate-200 rounded-xl p-8 text-center cursor-pointer hover:border-primary-400 transition-colors" onClick={()=>fileRef.current?.click()}>
        <Upload size={28} className="mx-auto text-gray-300 mb-2"/>
        {file ? <p className="text-sm font-semibold text-primary-600">{file.name}</p> : <p className="text-sm text-gray-400">Click to choose Excel file (.xlsx)</p>}
        <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={e=>{ setFile(e.target.files[0]); setResult(null); }}/>
      </div>

      {file && (
        <button onClick={upload} disabled={uploading} className="btn-primary w-full justify-center">
          {uploading?<Spinner size="sm"/>:<Upload size={16}/>} Upload & Generate Bills for {MONTHS[month-1]} {year}
        </button>
      )}

      {result && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            {[['Created',result.created,'bg-green-50 text-green-700'],['Updated',result.updated,'bg-blue-50 text-blue-700'],['Not Found',result.skipped,'bg-red-50 text-red-700']].map(([l,v,c])=>(
              <div key={l} className={`card text-center ${c}`}><p className="text-2xl font-bold">{v}</p><p className="text-xs font-medium">{l}</p></div>
            ))}
          </div>
          {result.not_found?.length > 0 && (
            <div className="bg-yellow-50 rounded-xl p-3">
              <p className="text-xs font-semibold text-yellow-700">Not found ({result.not_found.length}): {result.not_found.slice(0,10).join(', ')}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Bill Report (like the PDF) ────────────────────────────────────────────────
function BillReport({ hostels }) {
  const [month, setMonth]       = useState(new Date().getMonth() + 1);
  const [year, setYear]         = useState(new Date().getFullYear());
  const [hostelId, setHostelId] = useState('');
  const [report, setReport]     = useState(null);
  const [loading, setLoading]   = useState(false);
  const [payingId, setPayingId] = useState(null);
  const [search, setSearch]     = useState('');

  const handleMarkPaid = async (id) => {
    if (payingId) return;
    setPayingId(id);
    try {
      await monthlyBillAPI.markPaid(id);
      toast.success('Marked paid');
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not mark bill as paid');
    } finally {
      setPayingId(null);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await monthlyBillAPI.report({ month, year, hostel_id: hostelId||undefined });
      setReport(res.data);
    } catch(err) { toast.error(err.response?.data?.message||'Failed'); }
    finally { setLoading(false); }
  };

  const bills = report?.data?.filter(b =>
    !search || b.student_id?.user_id?.name?.toLowerCase().includes(search.toLowerCase()) ||
    b.student_id?.hostel_admission_no?.toLowerCase().includes(search.toLowerCase()) ||
    b.student_id?.reg_no?.toLowerCase().includes(search.toLowerCase())
  ) || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-end">
        <FormField label="Month">
          <select className="input" value={month} onChange={e=>setMonth(parseInt(e.target.value))}>
            {MONTHS.map((m,i)=><option key={i} value={i+1}>{m}</option>)}
          </select>
        </FormField>
        <FormField label="Year">
          <select className="input max-w-[110px]" value={year} onChange={e=>setYear(parseInt(e.target.value))}>
            {CALENDAR_YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </FormField>
        <FormField label="Hostel">
          <select className="input" value={hostelId} onChange={e=>setHostelId(e.target.value)}>
            <option value="">All</option>
            {hostels.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}
          </select>
        </FormField>
        <button onClick={load} disabled={loading} className="btn-secondary">{loading?<Spinner size="sm"/>:null} Load Report</button>
        {report && (
          <button onClick={()=>monthlyBillAPI.export({ month, year, hostel_id:hostelId||undefined })} className="btn-primary">
            <Download size={15}/> Export Excel
          </button>
        )}
      </div>

      {report?.summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['Students', report.summary.total_students, 'bg-slate-50 text-primary-700'],
            ['Total Amount', `₹${report.summary.total_amount?.toLocaleString('en-IN')}`, 'bg-green-50 text-green-700'],
            ['Paid', report.summary.paid_count, 'bg-green-50 text-green-700'],
            ['Unpaid', report.summary.unpaid_count, 'bg-red-50 text-red-700'],
          ].map(([l,v,c])=>(
            <div key={l} className={`card text-center ${c}`}><p className="text-xl font-bold">{v}</p><p className="text-xs font-medium">{l}</p></div>
          ))}
        </div>
      )}

      {report && (
        <>
          <input className="input max-w-sm" placeholder="Search name or admission no..." value={search} onChange={e=>setSearch(e.target.value)} />

          <div className="card overflow-x-auto">
            <p className="text-xs text-gray-400 mb-3">Hostel bill for {report.month_label}</p>
            <table className="min-w-full text-xs">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  {['#','Name','Adm No','Att','HEF','HCE','HEC','HMCH','HGCH','HTC','HRR','HSW','HELC','Laundry','Total','Status'].map(h=>(
                    <th key={h} className="table-head py-2 px-3 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bills.map((b,i) => (
                  <tr key={b._id} className={`border-t border-gray-100 ${b.paid?'bg-green-50/30':''}`}>
                    <td className="table-cell text-center">{i+1}</td>
                    <td className="table-cell font-medium min-w-[150px]">{b.student_id?.user_id?.name}</td>
                    <td className="table-cell font-mono text-gray-500">{b.student_id?.hostel_admission_no||b.student_id?.reg_no}</td>
                    <td className="table-cell text-center font-semibold">{b.attendance}</td>
                    {[b.HEF_extra_fine,b.HCE_common_expense,b.HEC_establishment,b.HMCH_mess_charge,b.HGCH_guest_charge,b.HTC_telephone,b.HRR_room_rent,b.HSW_staff_wages,b.HELC_electricity,b.laundry_amount || 0].map((v,j)=>(
                      <td key={j} className={`table-cell text-right ${v>0&&j===0?'text-red-600 font-semibold':''}`}>{v}</td>
                    ))}
                    <td className="table-cell text-right font-bold text-primary-700">{b.total?.toLocaleString('en-IN')}</td>
                    <td className="table-cell text-center">
                      {b.paid
                        ? <span className="badge badge-green text-xs">PAID</span>
                        : <button type="button" disabled={payingId===b._id} onClick={()=>handleMarkPaid(b._id)} className="badge badge-yellow text-xs cursor-pointer hover:bg-green-100 disabled:opacity-60">{payingId===b._id?'SAVING...':'UNPAID'}</button>
                      }
                    </td>
                  </tr>
                ))}
              </tbody>
              {bills.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-primary-200 bg-primary-50 font-bold text-xs">
                    <td colSpan={3} className="table-cell">TOTAL ({bills.length} students)</td>
                    <td className="table-cell text-center">{bills.reduce((a,b)=>a+b.attendance,0)}</td>
                    {['HEF_extra_fine','HCE_common_expense','HEC_establishment','HMCH_mess_charge','HGCH_guest_charge','HTC_telephone','HRR_room_rent','HSW_staff_wages','HELC_electricity','laundry_amount'].map(f=>(
                      <td key={f} className="table-cell text-right">{bills.reduce((a,b)=>a+(b[f]||0),0).toLocaleString('en-IN')}</td>
                    ))}
                    <td className="table-cell text-right text-primary-700">{bills.reduce((a,b)=>a+b.total,0).toLocaleString('en-IN')}</td>
                    <td className="table-cell"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function MonthlyBill() {
  const [hostels, setHostels] = useState([]);
  const [tab, setTab]         = useState('report');

  useEffect(()=>{ hostelAPI.list().then(r=>setHostels(r.data.data)).catch(()=>{}); },[]);

  const tabs = [
    { id:'report',    label:'Bill Report' },
    { id:'generate',  label:'Generate bills' },
    { id:'upload',    label:'Upload Excel' },
    { id:'template',  label:'Fee Template' },
  ];

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Monthly Hostel Bill" subtitle="HEF · HCE · HEC · HMCH · HGCH · HTC · HRR · HSW · HELC" />

      <div className="flex gap-1.5 overflow-x-auto bg-white rounded-2xl p-1.5 border border-slate-100 flex-nowrap">
        {tabs.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)}
            className={`px-4 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-all flex-shrink-0 ${tab===t.id?'btn-selected':'text-gray-600 hover:bg-slate-50'}`}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="card">
        {tab==='report'   && <BillReport hostels={hostels} />}
        {tab==='generate' && <GenerateBills hostels={hostels} />}
        {tab==='upload'   && <UploadBill />}
        {tab==='template' && <TemplateConfig />}
      </div>
    </div>
  );
}
