import React, { useState, useEffect } from 'react';
import { aiFlagAPI } from '../api';
import { PageHeader, Table, StatusBadge, Spinner } from '../components/common/UI';
import { Lightbulb, Play } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

export default function AIFlags() {
  const [flags,       setFlags]       = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [analyzing,   setAnalyzing]   = useState(false);
  const [updatingId,  setUpdatingId]  = useState(null);
  const [severityFilter, setSeverityFilter] = useState('');
  const [typeFilter, setTypeFilter]   = useState('');

  const fetch = () => {
    setLoading(true);
    const params = {};
    if (severityFilter) params.severity = severityFilter;
    if (typeFilter)     params.type     = typeFilter;
    aiFlagAPI.list(params).then(r => {
      setFlags(r.data.data);
      setSuggestions(r.data.suggestions || []);
    }).catch(err => {
      toast.error(err.response?.data?.message || 'Could not load flags');
    }).finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, [severityFilter, typeFilter]);

  const runAnalysis = async () => {
    setAnalyzing(true);
    try {
      const res = await aiFlagAPI.analyze();
      toast.success(res.data.message);
      setSuggestions(res.data.suggestions || []);
      fetch();
    } catch { toast.error('Could not run checks'); }
    finally { setAnalyzing(false); }
  };

  const handleAck = async (id, status) => {
    if (updatingId) return;
    setUpdatingId(id);
    try {
      await aiFlagAPI.update(id, { status });
      toast.success(`Flag ${status}`);
      fetch();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update flag');
    } finally {
      setUpdatingId(null);
    }
  };

  const severityColor = { info:'badge-blue', warning:'badge-yellow', critical:'badge-red' };
  const typeLabel = {
    frequent_absence:    'Frequent Absence',
    late_return_pattern: 'Late Return Pattern',
    fee_overdue:         'Fee Overdue',
    mess_skip_pattern:   'Mess Skip Pattern',
    multiple_complaints: 'Multiple Complaints',
    discipline_escalation: 'Discipline Escalation',
    unusual_visitor:     'Unusual Visitor',
  };

  const openCount    = flags.filter(f=>f.status==='open').length;
  const criticalCount = flags.filter(f=>f.severity==='critical'&&f.status==='open').length;

  const columns = [
    { key:'student_id', label:'Student', render:s=>s?<div><p className="text-sm font-semibold">{s?.user_id?.name}</p><p className="text-xs text-gray-400">{s?.reg_no}</p></div>:<span className="text-gray-400 text-sm">Not provided</span> },
    { key:'type', label:'Flag Type', render:v=><span className="text-sm">{typeLabel[v]||v?.replace(/_/g,' ')}</span> },
    { key:'title', label:'Details', render:v=><p className="text-sm text-gray-600 max-w-[180px] truncate">{v?.replace(/^Fee overdue (.+) \u2014 (\d+) days$/, 'Fee of $1 is $2 days overdue')}</p> },
    { key:'severity', label:'Severity', render:v=><span className={`badge ${severityColor[v]||'badge-gray'} capitalize`}>{v}</span> },
    { key:'status', label:'Status', render:v=><StatusBadge status={v}/> },
    { key:'createdAt', label:'Flagged', render:v=><span className="text-xs text-gray-400">{format(new Date(v),'dd MMM, HH:mm')}</span> },
    { key:'_id', label:'Action', render:(id,row)=>(
      row.status==='open'&&(
        <div className="flex gap-1.5">
          <button type="button" disabled={updatingId===id} onClick={()=>handleAck(id,'acknowledged')} className="btn-secondary py-1.5 text-xs">{updatingId===id?'Saving...':'Acknowledge'}</button>
          <button type="button" disabled={updatingId===id} onClick={()=>handleAck(id,'resolved')} className="btn-primary py-1.5 text-xs">{updatingId===id?'Saving...':'Resolve'}</button>
        </div>
      )
    )},
  ];

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Review flags" subtitle={`${openCount} open · ${criticalCount} critical`}
        actions={
          <button onClick={runAnalysis} disabled={analyzing} className="btn-primary">
            {analyzing?<Spinner size="sm"/>:<Play size={16} aria-hidden="true" />} Run checks
          </button>
        }/>

      {suggestions.length > 0 && (
        <div className="card bg-gradient-to-r from-slate-50 to-teal-50 border border-slate-200">
          <h3 className="text-sm font-semibold text-primary-700 mb-3 flex items-center gap-2">
            <Lightbulb size={16}/> Suggested follow-up
          </h3>
          <div className="space-y-2">
            {suggestions.map((s,i) => (
              <div key={i} className="bg-white rounded-xl px-4 py-2.5">
                <p className="text-sm text-gray-700">{s}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { l:'Open',        v:openCount,      c:'bg-yellow-50 text-yellow-700' },
          { l:'Critical',    v:criticalCount,  c:'bg-red-50 text-red-700' },
          { l:'Acknowledged', v:flags.filter(f=>f.status==='acknowledged').length, c:'bg-blue-50 text-blue-700' },
          { l:'Resolved',    v:flags.filter(f=>f.status==='resolved').length, c:'bg-green-50 text-green-700' },
        ].map(s=>(
          <div key={s.l} className={`card text-center ${s.c}`}>
            <p className="text-2xl font-bold">{s.v}</p>
            <p className="text-xs font-medium mt-0.5">{s.l}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card flex gap-3 flex-wrap">
        <select className="input max-w-xs" value={severityFilter} onChange={e=>setSeverityFilter(e.target.value)}>
          <option value="">All severities</option>
          {['info','warning','critical'].map(s=><option key={s} value={s} className="capitalize">{s}</option>)}
        </select>
        <select className="input max-w-xs" value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}>
          <option value="">All types</option>
          {Object.entries(typeLabel).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <div className="card">
        <Table columns={columns} data={flags} loading={loading} emptyText="No flags match these filters." />
      </div>
    </div>
  );
}
