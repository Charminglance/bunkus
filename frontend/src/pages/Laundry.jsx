import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, MapPin, RefreshCw, Shirt, Tag } from 'lucide-react';
import toast from 'react-hot-toast';
import { laundryAPI } from '../api';
import { EmptyState, FormField, PageHeader, Spinner } from '../components/common/UI';
import { useAuth } from '../context/AuthContext';
import './Laundry.css';

const amount = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const money = paise => amount.format(paise / 100);
const stamp = date => new Date(date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const errorMessage = error => error.response?.data?.message || 'Something went wrong. Try again.';
const statuses = {
  requested: ['Awaiting pickup', 'badge-blue'],
  picked_up: ['Picked up', 'badge-yellow'],
  returned: ['Returned', 'badge-green'],
  cancelled: ['Cancelled', 'badge-gray'],
  open: ['Under review', 'badge-yellow'],
};

function useLaundryData(fetchData) {
  const [state, setState] = useState({});
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    fetchData().then(
      response => { if (active) setState({ key: fetchData, data: response.data.data }); },
      error => { if (active) setState({ key: fetchData, error: errorMessage(error) }); },
    );
    return () => { active = false; };
  }, [fetchData, version]);
  return { ...(state.key === fetchData ? state : {}), refresh: () => setVersion(value => value + 1) };
}

function useSave(onSaved) {
  const [saving, setSaving] = useState(false);
  async function save(operation, message) {
    if (saving) return false;
    setSaving(true);
    try {
      await operation();
      toast.success(message);
      onSaved();
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      if (error.response?.status === 409) onSaved();
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { saving, save };
}

function JobList({ title, jobs, empty, render }) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {jobs.length ? <ul className="grid gap-3 lg:grid-cols-2">{jobs.map(job => <li className="min-w-0" key={job._id}>{render(job)}</li>)}</ul>
        : <p className="card text-sm text-slate-600">{empty}</p>}
    </section>
  );
}

function JobCard({ job, showStudent, children }) {
  const [label, badge] = statuses[job.dispute_status === 'open' ? 'open' : job.status];
  return (
    <article className="card h-full space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words font-semibold text-slate-900">{showStudent ? job.student_name : 'Bucket ' + job.bucket_tag}</h3>
          <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600">
            <MapPin size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{job.hostel_name} · Room {job.room_number}</span>
          </p>
        </div>
        <span className={'badge ' + badge}>{label}</span>
      </div>
      {showStudent && <p className="flex items-center gap-1.5 text-sm text-slate-700"><Tag size={15} aria-hidden="true" /> Bucket {job.bucket_tag}</p>}
      {job.max_charge_paise != null && <p className="text-sm text-slate-700">Maximum charge {money(job.max_charge_paise)}</p>}
      <p className="text-xs text-slate-600">{stamp(job.returned_at || job.createdAt)}{job.worker_id?.name && ' · ' + job.worker_id.name}</p>
      {job.status === 'returned' && <p className="font-semibold tabular-nums">{money(job.charge_paise)} <span className="text-sm font-normal text-slate-600">student charge</span></p>}
      {job.note && <p className="break-words text-sm text-slate-700">{job.note}</p>}
      {job.dispute_reason && <p className="break-words text-sm text-slate-700"><strong>Reported issue</strong> · {job.dispute_reason}</p>}
      {job.resolution && <p className="break-words text-sm text-slate-700"><strong>Resolution</strong> · {job.resolution}</p>}
      {children}
    </article>
  );
}

function PickupForm({ residence, refresh }) {
  const [tag, setTag] = useState('');
  const [maximum, setMaximum] = useState('');
  const { saving, save } = useSave(refresh);
  async function submit(event) {
    event.preventDefault();
    const request = {
      bucket_tag: tag.trim(),
      ...(maximum !== '' ? { max_charge_paise: Math.round(Number(maximum) * 100) } : {}),
    };
    if (await save(() => laundryAPI.request(request), 'Pickup requested')) {
      setTag('');
      setMaximum('');
    }
  }
  return (
    <section className="card border-l-4 border-l-teal-600">
      <h2 className="font-semibold text-slate-900">Request a pickup</h2>
      <p className="mt-1 text-sm text-slate-700">Label your bucket and leave it outside Room {residence.room} at {residence.hostel}. The worker will record the charge after returning it.</p>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={submit}>
        <div className="min-w-0 flex-1 basis-52">
          <FormField label="Tag on your bucket" required>
            <input className="input" required maxLength={24} autoCapitalize="characters" pattern="[A-Za-z0-9]+(-[A-Za-z0-9]+)*"
              placeholder="Letters, numbers or hyphens" value={tag} onChange={event => setTag(event.target.value)} />
          </FormField>
        </div>
        <div className="min-w-0 basis-48">
          <FormField label="Maximum charge (₹, optional)">
            <input className="input" type="number" inputMode="decimal" min="0" max="10000" step="0.01"
              value={maximum} onChange={event => setMaximum(event.target.value)} />
          </FormField>
        </div>
        <button className="btn-primary" disabled={saving}>Request pickup</button>
      </form>
    </section>
  );
}

function StudentJob({ job, refresh }) {
  const { saving, save } = useSave(refresh);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const canReport = job.status === 'returned' && job.dispute_status === 'none' && !job.finalized_at && Date.parse(job.review_until) > Date.now();
  return (
    <JobCard job={job}>
      {job.status === 'requested' && <button className="btn-secondary" disabled={saving}
        onClick={() => save(() => laundryAPI.change(job._id, 'cancel'), 'Pickup cancelled')}>Cancel pickup</button>}
      {job.billed_on && <Link className="inline-block text-sm font-semibold text-primary-700 underline" to="/fees">Included in your {job.billed_on} bill</Link>}
      {canReport && (
        <div className="space-y-2">
          <p className="text-sm text-slate-600">Report a problem by {stamp(job.review_until)}.</p>
          {reporting ? <form className="space-y-2" onSubmit={async event => {
            event.preventDefault();
            if (await save(() => laundryAPI.change(job._id, 'dispute', { reason }), 'Issue sent to the warden')) setReporting(false);
          }}>
            <FormField label="What happened?" required>
              <textarea className="input" rows={2} required maxLength={240} value={reason} onChange={event => setReason(event.target.value)} />
            </FormField>
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" disabled={saving}>Send issue</button>
              <button className="btn-secondary" type="button" onClick={() => setReporting(false)}>Back</button>
            </div>
          </form> : <button className="btn-secondary" onClick={() => setReporting(true)}>Report a problem</button>}
        </div>
      )}
    </JobCard>
  );
}

function StudentLaundry({ data, refresh }) {
  const active = data.requests.filter(job => job.is_open);
  const history = data.requests.filter(job => !job.is_open);
  const render = job => <StudentJob job={job} refresh={refresh} />;
  return <>
    {active.length ? <JobList title="Current pickup" jobs={active} render={render} />
      : data.residence ? <PickupForm residence={data.residence} refresh={refresh} />
        : <EmptyState icon={Shirt} title="Room allocation required" subtitle="You can request laundry pickup once you have an assigned room." />}
    <JobList title="Laundry history" jobs={history} empty="Your completed and cancelled pickups will appear here." render={render} />
  </>;
}

function ChargeField({ label, value, setValue, max = 10000 }) {
  return <FormField label={label} required>
    <input className="input" type="number" inputMode="decimal" min="0" max={max} step="0.01"
      required value={value} onChange={event => setValue(event.target.value)} />
  </FormField>;
}

function ReturnForm({ job, refresh, resolving = false }) {
  const [charge, setCharge] = useState(resolving ? job.charge_paise / 100 : '');
  const [workerAmount, setWorkerAmount] = useState(resolving ? job.worker_paise / 100 : '');
  const [note, setNote] = useState('');
  const { saving, save } = useSave(refresh);
  async function submit(event) {
    event.preventDefault();
    const charge_paise = Math.round(Number(charge) * 100);
    const fields = resolving
      ? { charge_paise, worker_paise: Math.round(Number(workerAmount) * 100), resolution: note }
      : { charge_paise, note };
    await save(() => laundryAPI.change(job._id, resolving ? 'resolve' : 'return', fields),
      resolving ? 'Issue resolved' : 'Return and charge recorded');
  }
  return <form className="space-y-3 border-t border-slate-200 pt-3" onSubmit={submit}>
    <div className="grid gap-3 sm:grid-cols-2">
      <ChargeField label={resolving ? 'Final student charge (₹)' : 'Actual charge (₹)'} value={charge} setValue={setCharge}
        max={job.max_charge_paise == null ? undefined : job.max_charge_paise / 100} />
      {resolving && <ChargeField label="Worker amount (₹)" value={workerAmount} setValue={setWorkerAmount} />}
    </div>
    <FormField label={resolving ? 'Resolution note' : 'Note (optional)'} required={resolving}>
      <textarea className="input" rows={2} maxLength={240} required={resolving} value={note} onChange={event => setNote(event.target.value)} />
    </FormField>
    <button className="btn-primary" disabled={saving}>{resolving ? 'Resolve issue' : 'Record return'}</button>
  </form>;
}

function ClaimButton({ job, refresh }) {
  const { saving, save } = useSave(refresh);
  return <button className="btn-primary" disabled={saving}
    onClick={() => save(() => laundryAPI.change(job._id, 'pick-up'), 'Pickup recorded')}>Confirm pickup</button>;
}

function WorkerLaundry({ data, refresh }) {
  return <>
    <p className="card text-sm text-slate-700">
      {data.hostel ? 'Pickup area · ' + data.hostel + '. Check the student, room and bucket tag before confirming a pickup.'
        : 'Ask the warden to assign you a hostel for laundry pickups.'}
    </p>
    <JobList title="In your care" jobs={data.pickedUp} empty="You have no buckets to return." render={job =>
      <JobCard job={job} showStudent><ReturnForm job={job} refresh={refresh} /></JobCard>} />
    <JobList title="Awaiting pickup" jobs={data.queue} empty="No pickups are waiting in your assigned hostel." render={job =>
      <JobCard job={job} showStudent><ClaimButton job={job} refresh={refresh} /></JobCard>} />
    <JobList title="Recent returns" jobs={data.history} empty="Your returned buckets will appear here." render={job => <JobCard job={job} showStudent />} />
  </>;
}

function AssignmentRow({ worker, assignment, hostels, refresh }) {
  const [hostel, setHostel] = useState(assignment || '');
  const { saving, save } = useSave(refresh);
  return <form className="card flex flex-wrap items-end gap-3" onSubmit={event => {
    event.preventDefault();
    save(() => laundryAPI.assign(worker._id, hostel || null), 'Worker assignment saved');
  }}>
    <div className="min-w-0 flex-1 basis-56">
      <FormField label={worker.name + ' · Pickup hostel'}>
        <select className="input" value={hostel} onChange={event => setHostel(event.target.value)}>
          <option value="">Unassigned</option>
          {hostels.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}
        </select>
      </FormField>
    </div>
    <button className="btn-secondary" disabled={saving || hostel === (assignment || '')}>Save assignment</button>
  </form>;
}

function Assignments() {
  const { data, error, refresh } = useLaundryData(laundryAPI.assignments);
  if (error) return <LoadError error={error} retry={refresh} />;
  if (!data) return <Spinner />;
  return <section className="space-y-3" aria-label="Worker assignments">
    <p className="text-sm text-slate-700">Assign a pickup hostel to each laundry worker using their Staff account.</p>
    {data.workers.length ? data.workers.map(worker => {
      const assignment = data.assignments.find(item => item.worker_id === worker._id)?.hostel_id;
      return <AssignmentRow key={worker._id + (assignment || '')} worker={worker} hostels={data.hostels} assignment={assignment} refresh={refresh} />;
    }) : <p className="card text-sm text-slate-600">There are no active Staff accounts for this college.</p>}
  </section>;
}

function WorkerPayout({ worker, period, refresh }) {
  const [recording, setRecording] = useState(false);
  const [reference, setReference] = useState('');
  const { saving, save } = useSave(refresh);
  return <article className="card space-y-3">
    <h3 className="font-semibold text-slate-900">{worker.name}</h3>
    <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
      <div><dt className="text-slate-600">Due for {worker.request_ids.length} jobs</dt><dd className="text-lg font-semibold tabular-nums">{money(worker.due_paise)}</dd></div>
      <div><dt className="text-slate-600">Recorded paid</dt><dd className="text-lg font-semibold tabular-nums">{money(worker.paid_paise)}</dd></div>
    </dl>
    {worker.worker_id && worker.due_paise > 0 && (recording ?
      <form className="space-y-3" onSubmit={async event => {
        event.preventDefault();
        if (await save(() => laundryAPI.recordPayout({
          worker_id: worker.worker_id, period, request_ids: worker.request_ids, amount_paise: worker.due_paise, reference,
        }), 'Payment recorded')) {
          setReference('');
          setRecording(false);
        }
      }}>
        <FormField label="Payment reference" required>
          <input className="input" maxLength={100} value={reference} onChange={event => setReference(event.target.value)} required />
        </FormField>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={saving}>Confirm {money(worker.due_paise)} paid</button>
          <button className="btn-secondary" type="button" onClick={() => setRecording(false)}>Back</button>
        </div>
      </form> : <button className="btn-secondary" onClick={() => setRecording(true)}>Record payment</button>)}
  </article>;
}

function Payouts() {
  const [period, setPeriod] = useState('');
  const load = useCallback(() => laundryAPI.payouts(period || undefined), [period]);
  const { data, error, refresh } = useLaundryData(load);
  const [exporting, setExporting] = useState(false);
  async function exportReport() {
    setExporting(true);
    try { await laundryAPI.exportPayout(data.period); }
    catch (error) { toast.error(errorMessage(error)); }
    finally { setExporting(false); }
  }
  return <section className="space-y-3" aria-label="Worker payouts">
    <div className="card flex flex-wrap items-end gap-3">
      <FormField label="Month of return">
        <input className="input" type="month" value={period || data?.period || ''} onChange={event => setPeriod(event.target.value)} />
      </FormField>
      <button className="btn-secondary" disabled={!data || exporting} onClick={exportReport}>
        <ArrowDownToLine size={16} aria-hidden="true" /> Export report
      </button>
      <p className="basis-full text-sm text-slate-600">Totals include returns that have cleared review. Pay workers outside Bunkus, then record the payment here.</p>
    </div>
    {error ? <LoadError error={error} retry={refresh} /> : !data ? <Spinner /> : <>
      {data.workers.length ? <div className="grid gap-3 lg:grid-cols-2">{data.workers.map(worker =>
        <WorkerPayout key={worker.worker_id || 'former'} worker={worker} period={data.period} refresh={refresh} />)}</div>
        : <p className="card text-sm text-slate-600">No payouts for this month yet.</p>}
      {data.payouts.length > 0 && <section className="card space-y-2">
        <h3 className="font-semibold">Recorded payments</h3>
        <ul className="divide-y divide-slate-200">{data.payouts.map(payout =>
          <li key={payout._id} className="flex flex-wrap justify-between gap-x-3 py-2 text-sm">
            <span className="min-w-0 break-words">{payout.worker_id?.name || 'Former staff member'} · {payout.reference} · {stamp(payout.createdAt)}</span>
            <strong>{money(payout.amount_paise)}</strong>
          </li>)}</ul>
      </section>}
    </>}
  </section>;
}

function LoadError({ error, retry }) {
  return <div className="card flex flex-wrap items-center gap-3" role="alert">
    <p className="text-sm text-slate-700">{error}</p>
    <button className="btn-secondary" onClick={retry}>Retry</button>
  </div>;
}

function LaundryWorkspace({ role }) {
  const [view, setView] = useState('Requests');
  const { data, error, refresh } = useLaundryData(laundryAPI.list);
  const student = role === 'student';
  const worker = role === 'staff';
  const managing = !student && !worker;
  const subtitle = student ? 'Request pickup from your room and track each return.'
    : worker ? 'Collect tagged buckets, then record the actual charge after return.'
    : 'Oversee pickups, resolve issues and track worker payments.';
  return <div className="laundry-page mx-auto max-w-6xl space-y-5">
    <PageHeader title="Laundry" subtitle={subtitle} actions={view === 'Requests' && (
      <button className="btn-secondary" onClick={refresh}><RefreshCw size={16} aria-hidden="true" /> Refresh</button>
    )} />
    {managing && <div className="flex flex-wrap gap-2" role="group" aria-label="Laundry views">
      {['Requests', 'Assign workers', 'Payouts'].map(label => <button key={label} aria-pressed={view === label}
        className={view === label ? 'btn-primary' : 'btn-secondary'} onClick={() => setView(label)}>{label}</button>)}
    </div>}
    {view === 'Assign workers' && <Assignments />}
    {view === 'Payouts' && <Payouts />}
    {view === 'Requests' && (error ? <LoadError error={error} retry={refresh} /> : !data ? <Spinner />
      : student ? <StudentLaundry data={data} refresh={refresh} />
      : worker ? <WorkerLaundry data={data} refresh={refresh} />
      : <>
        <JobList title="Open requests" jobs={data.queue} empty="There are no open laundry requests." render={job => <JobCard job={job} showStudent />} />
        <JobList title="Issues for review" jobs={data.disputes} empty="There are no reported issues to review." render={job =>
          <JobCard job={job} showStudent><ReturnForm job={job} refresh={refresh} resolving /></JobCard>} />
        <JobList title="Recent activity" jobs={data.history} empty="Completed and cancelled pickups will appear here." render={job => <JobCard job={job} showStudent />} />
      </>)}
  </div>;
}

export default function Laundry() {
  const { user, selectedCollegeId } = useAuth();
  if (user.user_type === 'super_admin' && !selectedCollegeId) {
    return <EmptyState icon={Shirt} title="Select a college" subtitle="Choose a college in the sidebar to manage its laundry." />;
  }
  return <LaundryWorkspace key={selectedCollegeId || user._id} role={user.user_type} />;
}
