import React, { useState, useEffect } from 'react';
import { roomRequestAPI, hostelAPI, roomAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Modal, Table, StatusBadge, FormField, Spinner } from '../components/common/UI';
import { BedDouble, Check, X, Eye, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

export default function RoomRequests() {
  const { isRole } = useAuth();
  const [tab, setTab]           = useState('applications');
  const [applications, setApplications] = useState([]);
  const [changes,      setChanges]      = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [selected,     setSelected]     = useState(null); // for review modal
  const [saving,       setSaving]       = useState(false);
  // for allocating a room when approving
  const [rooms,        setRooms]        = useState([]);
  const [selectedRoom, setSelectedRoom] = useState('');
  const [selectedBed,  setSelectedBed]  = useState('');
  const [beds,         setBeds]         = useState([]);
  const [rejectReason, setRejectReason] = useState('');

  const [runningAI, setRunningAI] = useState(false);

  const handleRunAISmartAllocation = async () => {
    setRunningAI(true);
    try {
      const res = await roomRequestAPI.smartAllocate({});
      toast.success(res.data.message || 'AI smart allocation completed!');
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'AI allocation failed');
    } finally {
      setRunningAI(false);
    }
  };

  const fetchAll = () => {
    setLoading(true);
    const params = statusFilter ? { status: statusFilter } : {};
    Promise.all([
      roomRequestAPI.listApps(params),
      roomRequestAPI.listChanges(params),
    ]).then(([apps, chgs]) => {
      setApplications(apps.data.data);
      setChanges(chgs.data.data);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { fetchAll(); }, [statusFilter]);

  // Load rooms when a request is selected for approval
  useEffect(() => {
    if (selected) {
      const hostelId = selected.preferred_hostel_id?._id || selected.current_hostel_id?._id;
      if (hostelId) {
        roomAPI.list({ hostel_id: hostelId, status: 'available' })
          .then(r => setRooms(r.data.data));
      } else {
        hostelAPI.list().then(h => {
          const firstHostel = h.data.data[0];
          if (firstHostel) roomAPI.list({ hostel_id: firstHostel._id, status: 'available' }).then(r => setRooms(r.data.data));
        });
      }
    }
  }, [selected]);

  useEffect(() => {
    if (selectedRoom) {
      roomAPI.beds(selectedRoom).then(r => setBeds(r.data.data.filter(b => !b.occupied)));
    } else { setBeds([]); }
    setSelectedBed('');
  }, [selectedRoom]);

  const handleApproveApp = async () => {
    setSaving(true);
    try {
      await roomRequestAPI.reviewApp(selected._id, {
        status: 'approved',
        allocated_room_id: selectedRoom || undefined,
        allocated_bed_id:  selectedBed  || undefined,
        reviewed_at: new Date(),
      });
      toast.success('Application approved!');
      setSelected(null); setSelectedRoom(''); setSelectedBed(''); setRejectReason('');
      fetchAll();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleRejectApp = async () => {
    if (!rejectReason.trim()) return toast.error('Enter rejection reason');
    setSaving(true);
    try {
      await roomRequestAPI.reviewApp(selected._id, { status: 'rejected', rejection_reason: rejectReason });
      toast.success('Application rejected');
      setSelected(null); setRejectReason('');
      fetchAll();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleApproveChange = async () => {
    setSaving(true);
    try {
      await roomRequestAPI.reviewChange(selected._id, {
        status: 'approved',
        new_room_id: selectedRoom || undefined,
        new_bed_id:  selectedBed  || undefined,
      });
      toast.success('Room change approved & completed!');
      setSelected(null); setSelectedRoom(''); setSelectedBed('');
      fetchAll();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const handleRejectChange = async () => {
    if (!rejectReason.trim()) return toast.error('Enter rejection reason');
    setSaving(true);
    try {
      await roomRequestAPI.reviewChange(selected._id, { status: 'rejected', rejection_reason: rejectReason });
      toast.success('Change request rejected');
      setSelected(null); setRejectReason('');
      fetchAll();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const isApp    = tab === 'applications';
  const isChange = tab === 'changes';

  const pendingApps    = applications.filter(a => a.status === 'pending').length;
  const pendingChanges = changes.filter(c => c.status === 'pending').length;

  const appColumns = [
    { key: 'student_id', label: 'Student', render: s => (
      <div>
        <p className="text-sm font-semibold">{s?.user_id?.name}</p>
        <p className="text-xs text-gray-400">{s?.reg_no}</p>
      </div>
    )},
    { key: 'preferred_hostel_id', label: 'Preferred Hostel', render: h => (
      <p className="text-sm">{h?.name || <span className="text-gray-400">Any</span>}</p>
    )},
    { key: 'preferred_room_id', label: 'Preferred Room', render: r => (
      <p className="text-sm">{r ? `#${r.room_number}` : <span className="text-gray-400">Any</span>}</p>
    )},
    { key: 'academic_year', label: 'Year', render: v => <p className="text-sm">{v || '—'}</p> },
    { key: 'joining_date', label: 'Joining', render: v => (
      <p className="text-xs">{v ? format(new Date(v), 'dd MMM yyyy') : '—'}</p>
    )},
    { key: 'status', label: 'Status', render: v => <StatusBadge status={v} /> },
    { key: 'createdAt', label: 'Applied', render: v => (
      <p className="text-xs text-gray-400">{format(new Date(v), 'dd MMM, HH:mm')}</p>
    )},
    { key: '_id', label: '', render: (id, row) => (
      <button onClick={() => { setSelected(row); setSelectedRoom(''); setSelectedBed(''); setRejectReason(''); }}
        className="btn-secondary py-1.5 text-xs">
        <Eye size={13} /> Review
      </button>
    )},
  ];

  const changeColumns = [
    { key: 'student_id', label: 'Student', render: s => (
      <div>
        <p className="text-sm font-semibold">{s?.user_id?.name}</p>
        <p className="text-xs text-gray-400">{s?.reg_no}</p>
      </div>
    )},
    { key: 'current_room_id', label: 'Current Room', render: (r, row) => (
      <div>
        <p className="text-sm">{r ? `#${r.room_number}` : '—'}</p>
        <p className="text-xs text-gray-400">{row.current_hostel_id?.name}</p>
      </div>
    )},
    { key: 'preferred_room_id', label: 'Wants Room', render: (r, row) => (
      <div>
        <p className="text-sm">{r ? `#${r.room_number}` : 'Any'}</p>
        <p className="text-xs text-gray-400">{row.preferred_hostel_id?.name || '—'}</p>
      </div>
    )},
    { key: 'reason', label: 'Reason', render: v => (
      <p className="text-xs text-gray-600 max-w-[130px] truncate">{v}</p>
    )},
    { key: 'status', label: 'Status', render: v => <StatusBadge status={v} /> },
    { key: 'createdAt', label: 'Requested', render: v => (
      <p className="text-xs text-gray-400">{format(new Date(v), 'dd MMM, HH:mm')}</p>
    )},
    { key: '_id', label: '', render: (id, row) => (
      row.status === 'pending' && (
        <button onClick={() => { setSelected({ ...row, _isChange: true }); setSelectedRoom(''); setSelectedBed(''); setRejectReason(''); }}
          className="btn-secondary py-1.5 text-xs">
          <Eye size={13} /> Review
        </button>
      )
    )},
  ];

  const isReviewChange = selected?._isChange;

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Room Requests"
        subtitle={`${pendingApps} new applications · ${pendingChanges} change requests`}
        actions={
          <div className="flex gap-2">
            <button onClick={handleRunAISmartAllocation} disabled={runningAI} className="btn-primary bg-purple-600 hover:bg-purple-700">
              {runningAI ? <Spinner size="sm" /> : '🤖 Run AI Smart Allocation'}
            </button>
            <button onClick={fetchAll} className="btn-secondary">
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        }
      />

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { l: 'Pending Applications', v: pendingApps,                                     c: 'bg-yellow-50 text-yellow-700' },
          { l: 'Approved Applications', v: applications.filter(a=>a.status==='approved').length, c: 'bg-green-50 text-green-700' },
          { l: 'Pending Changes',      v: pendingChanges,                                   c: 'bg-yellow-50 text-yellow-700' },
          { l: 'Completed Changes',    v: changes.filter(c=>c.status==='completed').length, c: 'bg-green-50 text-green-700' },
        ].map(s => (
          <div key={s.l} className={`card text-center ${s.c}`}>
            <p className="text-2xl font-bold">{s.v}</p>
            <p className="text-xs font-medium mt-0.5">{s.l}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 bg-white rounded-2xl p-1.5 border border-purple-100 w-fit">
        {[
          { id: 'applications', label: `🛏️ Room Applications (${pendingApps} pending)` },
          { id: 'changes',      label: `🔄 Change Requests (${pendingChanges} pending)` },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${tab === t.id ? 'bg-primary-600 text-white shadow' : 'text-gray-600 hover:bg-purple-50'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Status filter */}
      <div className="card flex gap-3 flex-wrap items-center">
        <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Filter:</label>
        {['', 'pending', 'approved', 'rejected', 'completed', 'waitlisted'].map(s => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all capitalize ${statusFilter === s ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {s || 'All'}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="card">
        {tab === 'applications'
          ? <Table columns={appColumns} data={applications} loading={loading} emptyText="No room applications" />
          : <Table columns={changeColumns} data={changes} loading={loading} emptyText="No room change requests" />
        }
      </div>

      {/* Review Modal */}
      <Modal open={!!selected} onClose={() => setSelected(null)} title={isReviewChange ? 'Review Room Change Request' : 'Review Room Application'} size="md">
        {selected && (
          <div className="space-y-5">
            {/* Student info */}
            <div className="bg-purple-50 rounded-xl p-4 space-y-2 text-sm">
              <p className="font-bold text-gray-800 text-base">{selected.student_id?.user_id?.name}</p>
              <p className="text-gray-500">{selected.student_id?.reg_no}</p>
              {isReviewChange ? (
                <>
                  <div className="grid grid-cols-2 gap-3 mt-2">
                    <div>
                      <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Current</p>
                      <p className="font-medium">{selected.current_hostel_id?.name || '—'}</p>
                      <p className="text-gray-500">Room #{selected.current_room_id?.room_number || '—'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Wants</p>
                      <p className="font-medium">{selected.preferred_hostel_id?.name || 'Any hostel'}</p>
                      <p className="text-gray-500">{selected.preferred_room_id ? `Room #${selected.preferred_room_id.room_number}` : 'Any room'}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Reason</p>
                    <p className="text-gray-700">{selected.reason}</p>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-3 mt-2">
                  <div>
                    <p className="text-xs text-gray-400 uppercase tracking-wider">Preferred Hostel</p>
                    <p className="font-medium">{selected.preferred_hostel_id?.name || 'Any'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 uppercase tracking-wider">Preferred Room</p>
                    <p className="font-medium">{selected.preferred_room_id ? `#${selected.preferred_room_id.room_number}` : 'Any'}</p>
                  </div>
                  {selected.academic_year && <div>
                    <p className="text-xs text-gray-400 uppercase tracking-wider">Academic Year</p>
                    <p className="font-medium">{selected.academic_year}</p>
                  </div>}
                  {selected.joining_date && <div>
                    <p className="text-xs text-gray-400 uppercase tracking-wider">Joining</p>
                    <p className="font-medium">{format(new Date(selected.joining_date), 'dd MMM yyyy')}</p>
                  </div>}
                  {selected.special_needs && <div className="col-span-2">
                    <p className="text-xs text-gray-400 uppercase tracking-wider">Special Needs</p>
                    <p className="font-medium">{selected.special_needs}</p>
                  </div>}
                  {selected.roommate_preference && <div className="col-span-2">
                    <p className="text-xs text-gray-400 uppercase tracking-wider">Preferred Roommate</p>
                    <p className="font-medium">{selected.roommate_preference}</p>
                  </div>}
                </div>
              )}
            </div>

            {/* Only show room assignment if pending */}
            {selected.status === 'pending' && (
              <>
                <div className="border-t border-gray-100 pt-4 space-y-3">
                  <p className="text-sm font-semibold text-gray-700">Assign Room (required to approve)</p>
                  <FormField label="Select Room">
                    <select className="input" value={selectedRoom} onChange={e => setSelectedRoom(e.target.value)}>
                      <option value="">— Choose available room —</option>
                      {rooms.map(r => (
                        <option key={r._id} value={r._id}>
                          Room #{r.room_number} · {r.room_type_id?.name} · {r.capacity - r.occupied} beds free
                        </option>
                      ))}
                    </select>
                  </FormField>
                  {beds.length > 0 && (
                    <FormField label="Select Bed">
                      <select className="input" value={selectedBed} onChange={e => setSelectedBed(e.target.value)}>
                        <option value="">— Choose bed —</option>
                        {beds.map(b => (
                          <option key={b._id} value={b._id}>Bed {b.bed_label}</option>
                        ))}
                      </select>
                    </FormField>
                  )}
                </div>

                <div className="border-t border-gray-100 pt-4 space-y-3">
                  <p className="text-sm font-semibold text-gray-700">Or Reject</p>
                  <FormField label="Rejection Reason">
                    <input className="input" value={rejectReason} onChange={e => setRejectReason(e.target.value)} placeholder="Reason for rejection..." />
                  </FormField>
                </div>

                <div className="flex gap-3 pt-2">
                  <button onClick={isReviewChange ? handleRejectChange : handleRejectApp}
                    disabled={saving || !rejectReason.trim()}
                    className="btn-danger flex-1 justify-center">
                    {saving ? <Spinner size="sm" /> : <X size={15} />} Reject
                  </button>
                  <button onClick={isReviewChange ? handleApproveChange : handleApproveApp}
                    disabled={saving || !selectedRoom}
                    className="btn-primary flex-1 justify-center">
                    {saving ? <Spinner size="sm" /> : <Check size={15} />}
                    {isReviewChange ? 'Approve & Move' : 'Approve & Allocate'}
                  </button>
                </div>
                {!selectedRoom && (
                  <p className="text-xs text-gray-400 text-center">Select a room above to enable approval</p>
                )}
              </>
            )}

            {/* Already reviewed */}
            {selected.status !== 'pending' && (
              <div className={`rounded-xl p-4 text-sm ${selected.status === 'approved' || selected.status === 'completed' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
                <p className="font-semibold capitalize">Status: {selected.status}</p>
                {selected.rejection_reason && <p className="mt-1">Reason: {selected.rejection_reason}</p>}
                {selected.reviewed_by && <p className="text-xs mt-1 opacity-70">Reviewed by {selected.reviewed_by?.name}</p>}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
