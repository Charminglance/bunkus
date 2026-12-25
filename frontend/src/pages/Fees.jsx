import React, { useState, useEffect } from 'react';
import { feesAPI, feesExtraAPI, studentAPI, hostelAPI, receiptAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Modal, Table, StatusBadge, FormField, Spinner } from '../components/common/UI';
import { Wallet, Plus, CreditCard, AlertCircle, Receipt, Download, Users, Landmark, Coins, Printer } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

export default function Fees() {
  const { user, isRole, selectedCollegeId } = useAuth();
  const canManage = isRole('college_admin', 'super_admin');
  const [tab, setTab]         = useState('invoices');
  const [invoices, setInvoices] = useState([]);
  const [fines,    setFines]   = useState([]);
  const [ledgers,  setLedgers] = useState([]);
  const [summary,  setSummary] = useState(null);
  const [students, setStudents] = useState([]);
  const [hostels,  setHostels] = useState([]);
  const [loading,  setLoading] = useState(true);

  const [showInvoice,  setShowInvoice]  = useState(false);
  const [showBulk,     setShowBulk]     = useState(false);
  const [showFine,     setShowFine]     = useState(false);
  const [showCash,     setShowCash]     = useState(null);
  const [showLedger,   setShowLedger]   = useState(false);
  const [saving,       setSaving]       = useState(false);
  const [paying,       setPaying]       = useState(null);
  const [payingFine,   setPayingFine]   = useState(null);

  const [invoiceForm, setInvoiceForm] = useState({ student_id:'', ledger_id:'', amount:'', description:'', due_date:'', period:'' });
  const [bulkForm,    setBulkForm]    = useState({ ledger_id:'', amount:'', description:'', due_date:'', period:'', hostel_id:'', scope:'all' });
  const [fineForm,    setFineForm]    = useState({ student_id:'', reason:'', category:'other', amount:'' });
  const [cashForm,    setCashForm]    = useState({ method:'cash', reference_no:'', remarks:'' });
  const [ledgerForm,  setLedgerForm]  = useState({ name:'', type:'income' });

  const fetchAll = () => {
    setLoading(true);
    const canStaff = isRole('warden','college_admin','super_admin');
    const scope = selectedCollegeId ? { college_id: selectedCollegeId } : {};
    const proms = [
      feesAPI.invoices(scope),
      feesAPI.fines(scope),
      canStaff ? feesAPI.ledgers(scope) : Promise.resolve({ data: { data: [] } }),
    ];
    if (canStaff) proms.push(feesAPI.summary());
    Promise.all(proms).then(([inv, fin, led, sum]) => {
      setInvoices(inv.data.data);
      setFines(fin.data.data);
      setLedgers(led.data.data);
      if (sum) setSummary(sum.data.data);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { fetchAll(); }, [selectedCollegeId]);
  useEffect(() => {
    if (isRole('warden','college_admin','super_admin')) {
      const scope = selectedCollegeId ? { college_id: selectedCollegeId } : {};
      studentAPI.list({ limit:500, ...scope }).then(r => setStudents(r.data.data));
      hostelAPI.list(scope).then(r => setHostels(r.data.data));
    }
  }, [selectedCollegeId]);

  const handlePayRazorpay = async (invoice) => {
    setPaying(invoice._id);
    try {
      const res = await feesAPI.createOrder(invoice._id);
      const { order_id, amount, currency, key_id } = res.data.data;
      const loadRzp = () => new Promise(resolve => {
        if (window.Razorpay) return resolve();
        const s = document.createElement('script');
        s.src = 'https://checkout.razorpay.com/v1/checkout.js';
        s.onload = resolve;
        document.body.appendChild(s);
      });
      await loadRzp();
      new window.Razorpay({
        key: key_id, amount, currency,
        name: 'Bunkus', description: invoice.description || 'Fee Payment',
        order_id,
        handler: async (resp) => {
          try {
            await feesAPI.verifyPayment(invoice._id, resp);
            toast.success('Payment received');
            fetchAll();
          } catch { toast.error('Payment verification failed'); }
        },
        prefill: { name: user?.name, email: user?.email },
        theme: { color: '#1d4ed8' }
      }).open();
    } catch { toast.error('Failed to initiate payment'); }
    finally { setPaying(null); }
  };

  const handleCashPayment = async () => {
    if (!showCash) return;
    setSaving(true);
    try {
      await feesExtraAPI.addTransaction({ invoice_id: showCash._id, amount: showCash.amount - showCash.paid_amount, ...cashForm });
      toast.success('Payment recorded');
      setShowCash(null);
      setCashForm({ method:'cash', reference_no:'', remarks:'' });
      fetchAll();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    if (!invoiceForm.student_id) return toast.error('Select a student');
    setSaving(true);
    try {
      await feesAPI.createInvoice(invoiceForm);
      toast.success('Invoice created');
      setShowInvoice(false);
      setInvoiceForm({ student_id:'', ledger_id:'', amount:'', description:'', due_date:'', period:'' });
      fetchAll();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleBulkInvoice = async (e) => {
    e.preventDefault();
    if (!bulkForm.ledger_id || !bulkForm.amount) return toast.error('Select ledger and enter amount');
    setSaving(true);
    try {
      const params = { limit:1000 };
      if (selectedCollegeId) params.college_id = selectedCollegeId;
      if (bulkForm.scope === 'hostel' && bulkForm.hostel_id) params.hostel_id = bulkForm.hostel_id;
      const res = await studentAPI.list(params);
      const student_ids = res.data.data.map(s => s._id);
      if (!student_ids.length) return toast.error('No students found');
      await feesExtraAPI.bulkInvoice({ student_ids, ledger_id:bulkForm.ledger_id, amount:parseFloat(bulkForm.amount), description:bulkForm.description, due_date:bulkForm.due_date, period:bulkForm.period });
      toast.success(`${student_ids.length} invoices created`);
      setShowBulk(false);
      setBulkForm({ ledger_id:'', amount:'', description:'', due_date:'', period:'', hostel_id:'', scope:'all' });
      fetchAll();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleCreateFine = async (e) => {
    e.preventDefault();
    if (!fineForm.student_id) return toast.error('Select a student');
    setSaving(true);
    try {
      await feesAPI.createFine(fineForm);
      toast.success('Fine imposed');
      setShowFine(false);
      setFineForm({ student_id:'', reason:'', category:'other', amount:'' });
      fetchAll();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleCreateLedger = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await feesExtraAPI.createLedger(ledgerForm);
      toast.success('Ledger created');
      setShowLedger(false);
      setLedgerForm({ name:'', type:'income' });
      fetchAll();
    } catch(err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const invoiceColumns = [
    { key:'student_id', label:'Student', render:s=>(
      <div><p className="text-sm font-semibold">{s?.user_id?.name}</p><p className="text-xs text-gray-400">{s?.reg_no}</p></div>
    )},
    { key:'invoice_no', label:'Invoice', render:v=><span className="text-xs font-mono text-gray-500">{v}</span> },
    { key:'description', label:'Description', render:v=><p className="text-sm max-w-[140px] truncate">{v}</p> },
    { key:'amount', label:'Amount', render:(v,row)=>(
      <div>
        <p className="font-bold text-gray-800">₹{v?.toLocaleString('en-IN')}</p>
        {row.laundry_amount > 0 && <p className="text-xs text-slate-600">Includes ₹{row.laundry_amount.toLocaleString('en-IN')} laundry</p>}
        {row.paid_amount>0&&<p className="text-xs text-green-600">Paid: ₹{row.paid_amount?.toLocaleString('en-IN')}</p>}
        {row.paid_amount>0&&row.paid_amount<row.amount&&<p className="text-xs text-orange-600">Due: ₹{(row.amount-row.paid_amount).toLocaleString('en-IN')}</p>}
      </div>
    )},
    { key:'due_date', label:'Due', render:v=>v?<span className={`text-xs ${new Date(v)<new Date()?'text-red-600 font-semibold':''}`}>{format(new Date(v),'dd MMM yyyy')}</span>:'Not provided' },
    { key:'status', label:'Status', render:v=><StatusBadge status={v}/> },
    { key:'_id', label:'', render:(id,row)=>(
      <div className="flex gap-1.5 flex-wrap">
        {/* Receipt button — always available */}
        <button onClick={()=>receiptAPI.openReceipt(id)} className="btn-secondary py-1.5 text-xs" title="Print Receipt">
          <Printer size={12}/>
        </button>
        {row.status!=='paid'&&(
          <>
            <button onClick={()=>handlePayRazorpay(row)} disabled={paying===id} className="btn-primary py-1.5 text-xs">
              {paying===id?<Spinner size="sm"/>:<CreditCard size={12}/>} Pay
            </button>
            {isRole('warden','college_admin','super_admin')&&(
              <button onClick={()=>setShowCash(row)} className="btn-secondary py-1.5 text-xs"><Coins size={12}/> Cash</button>
            )}
          </>
        )}
      </div>
    )},
  ];

  const fineColumns = [
    { key:'student_id', label:'Student', render:s=><div><p className="text-sm font-semibold">{s?.user_id?.name}</p><p className="text-xs text-gray-400">{s?.reg_no}</p></div> },
    { key:'reason', label:'Reason', render:v=><p className="text-sm max-w-[140px] truncate">{v}</p> },
    { key:'category', label:'Category', render:v=><span className="badge badge-yellow capitalize">{v}</span> },
    { key:'amount', label:'Amount', render:v=><span className="font-bold text-rose-600">₹{v}</span> },
    { key:'paid', label:'Status', render:v=><StatusBadge status={v?'paid':'unpaid'}/> },
    { key:'_id', label:'', render:(id,row)=>(
      !row.paid&&isRole('warden','college_admin','super_admin')&&(
        <button type="button" disabled={payingFine===id} onClick={async()=>{
          if (payingFine) return;
          setPayingFine(id);
          try { await feesAPI.payFine(id); toast.success('Fine marked paid'); fetchAll(); }
          catch (err) { toast.error(err.response?.data?.message || 'Could not mark fine as paid'); }
          finally { setPayingFine(null); }
        }} className="btn-secondary py-1.5 text-xs">{payingFine===id?'Saving...':'Mark Paid'}</button>
      )
    )},
  ];

  const allPaid   = invoices.filter(i=>i.status==='paid').reduce((a,i)=>a+i.amount,0);
  const allUnpaid = invoices.filter(i=>i.status!=='paid').reduce((a,i)=>a+(i.amount-i.paid_amount),0);
  const totalFines = fines.filter(f=>!f.paid).reduce((a,f)=>a+f.amount,0);

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Fees & Finance" subtitle={isRole('student') ? 'Review your fees, fines and receipts' : 'Track collections and outstanding balances'}
        actions={isRole('warden','college_admin','super_admin')&&(
          <div className="flex gap-2 flex-wrap">
            <button onClick={()=>feesExtraAPI.exportInvoices(selectedCollegeId?{college_id:selectedCollegeId}:{})} className="btn-secondary text-xs"><Download size={14}/> Export</button>
            {canManage && <button onClick={()=>setShowLedger(true)} className="btn-secondary"><Landmark size={15}/> Ledgers</button>}
            <button onClick={()=>setShowFine(true)} className="btn-secondary"><AlertCircle size={15}/> Fine</button>
            <button onClick={()=>setShowInvoice(true)} className="btn-secondary"><Receipt size={15}/> Invoice</button>
            {canManage && <button onClick={()=>setShowBulk(true)} className="btn-primary"><Users size={15}/> Bulk Generate</button>}
          </div>
        )} />

      {/* Summary */}
      {isRole('warden','college_admin','super_admin')&&(
        <dl className="card grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ['Collected', `₹${allPaid.toLocaleString('en-IN')}`, 'text-emerald-800'],
            ['Outstanding', `₹${allUnpaid.toLocaleString('en-IN')}`, allUnpaid > 0 ? 'text-amber-800' : 'text-slate-900'],
            ['Unpaid fines', `₹${totalFines.toLocaleString('en-IN')}`, totalFines > 0 ? 'text-rose-800' : 'text-slate-900'],
            ['Invoices', invoices.length, 'text-slate-900'],
          ].map(([label, value, tone]) => (
            <div key={label} className="min-w-0 border-l border-slate-200 pl-3">
              <dt className="text-xs font-medium text-slate-600">{label}</dt>
              <dd className={`mt-1 text-xl font-bold tabular-nums [overflow-wrap:anywhere] ${tone}`}>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {/* Tabs */}
      <div className="card">
        <div role="group" aria-label="Finance records" className="mb-4 flex gap-1 border-b border-slate-100 pb-3">
          {['invoices', 'fines'].map(type => (
            <button type="button" key={type} aria-pressed={tab === type} onClick={() => setTab(type)} className="workspace-filter capitalize">
              {type} <span className="ml-1 tabular-nums text-slate-600">{type === 'invoices' ? invoices.length : fines.length}</span>
            </button>
          ))}
        </div>
        {tab==='invoices'
          ? <Table columns={isRole('student')?invoiceColumns.filter(c=>c.key!=='student_id'):invoiceColumns} data={invoices} loading={loading} emptyText="No invoices" />
          : <Table columns={isRole('student')?fineColumns.filter(c=>c.key!=='student_id'):fineColumns} data={fines} loading={loading} emptyText="No fines" />
        }
      </div>

      {/* ── Modals ── */}

      {/* Bulk Generate */}
      <Modal open={showBulk} onClose={()=>setShowBulk(false)} title="Bulk Generate Invoices" size="md">
        <form onSubmit={handleBulkInvoice} className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-800">Generate one invoice per student. Each student is notified via in-app notification.</div>
          <FormField label="Fee Type / Ledger" required>
            <select className="input" required value={bulkForm.ledger_id} onChange={e=>setBulkForm(f=>({...f,ledger_id:e.target.value}))}>
              <option value="">Select ledger...</option>
              {ledgers.filter(l=>l.type==='income').map(l=><option key={l._id} value={l._id}>{l.name}</option>)}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Amount (₹)" required><input className="input" type="number" required value={bulkForm.amount} onChange={e=>setBulkForm(f=>({...f,amount:e.target.value}))} placeholder="5500"/></FormField>
            <FormField label="Due Date" required><input className="input" type="date" required value={bulkForm.due_date} onChange={e=>setBulkForm(f=>({...f,due_date:e.target.value}))}/></FormField>
          </div>
          <FormField label="Description" required><input className="input" required value={bulkForm.description} onChange={e=>setBulkForm(f=>({...f,description:e.target.value}))} placeholder="Room rent for June 2026"/></FormField>
          <FormField label="Period"><input className="input" value={bulkForm.period} onChange={e=>setBulkForm(f=>({...f,period:e.target.value}))} placeholder="June 2026"/></FormField>
          <FormField label="Generate For">
            <select className="input" value={bulkForm.scope} onChange={e=>setBulkForm(f=>({...f,scope:e.target.value,hostel_id:''}))}>
              <option value="all">All Active Students</option>
              <option value="hostel">Specific Hostel</option>
            </select>
          </FormField>
          {bulkForm.scope==='hostel'&&(
            <FormField label="Hostel" required>
              <select className="input" required value={bulkForm.hostel_id} onChange={e=>setBulkForm(f=>({...f,hostel_id:e.target.value}))}>
                <option value="">Select hostel...</option>
                {hostels.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}
              </select>
            </FormField>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={()=>setShowBulk(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<Users size={15}/>} Generate</button>
          </div>
        </form>
      </Modal>

      {/* Single Invoice */}
      <Modal open={showInvoice} onClose={()=>setShowInvoice(false)} title="Create Invoice" size="md">
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <FormField label="Student" required>
            <select className="input" required value={invoiceForm.student_id} onChange={e=>setInvoiceForm(f=>({...f,student_id:e.target.value}))}>
              <option value="">Select student...</option>
              {students.map(s=><option key={s._id} value={s._id}>{s.user_id?.name} ({s.reg_no})</option>)}
            </select>
          </FormField>
          <FormField label="Ledger" required>
            <select className="input" required value={invoiceForm.ledger_id} onChange={e=>setInvoiceForm(f=>({...f,ledger_id:e.target.value}))}>
              <option value="">Select...</option>
              {ledgers.map(l=><option key={l._id} value={l._id}>{l.name}</option>)}
            </select>
          </FormField>
          <FormField label="Description" required><input className="input" required value={invoiceForm.description} onChange={e=>setInvoiceForm(f=>({...f,description:e.target.value}))} placeholder="e.g. Room rent for June 2026"/></FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Amount (₹)" required><input className="input" type="number" required value={invoiceForm.amount} onChange={e=>setInvoiceForm(f=>({...f,amount:e.target.value}))}/></FormField>
            <FormField label="Due Date"><input className="input" type="date" value={invoiceForm.due_date} onChange={e=>setInvoiceForm(f=>({...f,due_date:e.target.value}))}/></FormField>
          </div>
          <FormField label="Period"><input className="input" value={invoiceForm.period} onChange={e=>setInvoiceForm(f=>({...f,period:e.target.value}))} placeholder="June 2026"/></FormField>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={()=>setShowInvoice(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<Receipt size={15}/>} Create</button>
          </div>
        </form>
      </Modal>

      {/* Cash Payment */}
      <Modal open={!!showCash} onClose={()=>setShowCash(null)} title="Record Manual Payment" size="sm">
        {showCash&&(
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-3 text-sm">
              <p className="font-semibold">{showCash.student_id?.user_id?.name}</p>
              <p className="text-gray-500">{showCash.description}</p>
              <p className="text-lg font-bold text-primary-600 mt-1">Balance: ₹{(showCash.amount-showCash.paid_amount).toLocaleString('en-IN')}</p>
            </div>
            <FormField label="Payment Method">
              <select className="input" value={cashForm.method} onChange={e=>setCashForm(f=>({...f,method:e.target.value}))}>
                {['cash','bank_transfer','cheque','dd'].map(m=><option key={m} value={m} className="capitalize">{m.replace('_',' ')}</option>)}
              </select>
            </FormField>
            <FormField label="Reference / Cheque No."><input className="input" value={cashForm.reference_no} onChange={e=>setCashForm(f=>({...f,reference_no:e.target.value}))} placeholder="Optional"/></FormField>
            <FormField label="Remarks"><input className="input" value={cashForm.remarks} onChange={e=>setCashForm(f=>({...f,remarks:e.target.value}))} placeholder="Optional"/></FormField>
            <div className="flex justify-end gap-3">
              <button onClick={()=>setShowCash(null)} className="btn-secondary">Cancel</button>
              <button onClick={handleCashPayment} disabled={saving} className="btn-primary">{saving?<Spinner size="sm"/>:<Coins size={15}/>} Record Payment</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Fine */}
      <Modal open={showFine} onClose={()=>setShowFine(false)} title="Impose Fine" size="sm">
        <form onSubmit={handleCreateFine} className="space-y-4">
          <FormField label="Student" required>
            <select className="input" required value={fineForm.student_id} onChange={e=>setFineForm(f=>({...f,student_id:e.target.value}))}>
              <option value="">Select student...</option>
              {students.map(s=><option key={s._id} value={s._id}>{s.user_id?.name} ({s.reg_no})</option>)}
            </select>
          </FormField>
          <FormField label="Reason" required><input className="input" required value={fineForm.reason} onChange={e=>setFineForm(f=>({...f,reason:e.target.value}))}/></FormField>
          <FormField label="Category">
            <select className="input" value={fineForm.category} onChange={e=>setFineForm(f=>({...f,category:e.target.value}))}>
              {['late_return','damage','discipline','mess','other'].map(c=><option key={c} value={c} className="capitalize">{c.replace('_',' ')}</option>)}
            </select>
          </FormField>
          <FormField label="Amount (₹)" required><input className="input" type="number" required value={fineForm.amount} onChange={e=>setFineForm(f=>({...f,amount:e.target.value}))}/></FormField>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={()=>setShowFine(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-danger">{saving?<Spinner size="sm"/>:<AlertCircle size={15}/>} Impose Fine</button>
          </div>
        </form>
      </Modal>

      {/* Ledger Manager */}
      <Modal open={showLedger} onClose={()=>setShowLedger(false)} title="Manage Fee Ledgers" size="sm">
        <div className="space-y-4">
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {ledgers.map(l=>(
              <div key={l._id} className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-2.5">
                <span className="text-sm font-medium">{l.name}</span>
                <span className={`badge ${l.type==='income'?'badge-green':'badge-red'} capitalize`}>{l.type}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-gray-100 pt-4">
            <p className="text-xs font-semibold text-gray-500 mb-3">Add New Ledger</p>
            <form onSubmit={handleCreateLedger} className="space-y-3">
              <FormField label="Name" required><input className="input" required value={ledgerForm.name} onChange={e=>setLedgerForm(f=>({...f,name:e.target.value}))} placeholder="e.g. Water Charge"/></FormField>
              <FormField label="Type">
                <select className="input" value={ledgerForm.type} onChange={e=>setLedgerForm(f=>({...f,type:e.target.value}))}>
                  <option value="income">Income</option>
                  <option value="expense">Expense</option>
                </select>
              </FormField>
              <button type="submit" disabled={saving} className="btn-primary w-full justify-center">{saving?<Spinner size="sm"/>:<Plus size={15}/>} Add Ledger</button>
            </form>
          </div>
        </div>
      </Modal>
    </div>
  );
}
