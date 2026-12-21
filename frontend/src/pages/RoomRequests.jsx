import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { roomRequestAPI, hostelAPI, roomAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Modal, Table, StatusBadge, FormField, Spinner } from '../components/common/UI';
import { BedDouble, Check, X, Eye, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

export default function RoomRequests() {
  const { isRole } = useAuth();
  const [searchParams] = useSearchParams();
  const [tab, setTab]           = useState(searchParams.get('tab') === 'changes' ? 'changes' : 'applications');
  const [applications, setApplications] = useState([]);
  const [changes,      setChanges]      = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [selected,     setSelected]     = useState(null); // for review modal
  const [saving,       setSaving]       = useState(false);
  // for allocating a room when approving
  const [roomChoices, setRoomChoices] = useState({ status: 'loading', rooms: [] });
  const [selectedRoom, setSelectedRoom] = useState('');
  const [selectedBed,  setSelectedBed]  = useState('');
  const [beds,         setBeds]         = useState([]);
  const [rejectReason, setRejectReason] = useState('');

  const [runningAI, setRunningAI] = useState(false);

  const handleRunAISmartAllocation = async () => {
    setRunningAI(true);
    try {
      const res = await roomRequestAPI.smartAllocate({});
      toast.success(res.data.message || 'Room assignment complete');
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not assign rooms automatically');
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

  const openReview = (request) => {
    setSelectedRoom('');
    setSelectedBed('');
    setRejectReason('');
    setBeds([]);
    setRoomChoices({ status: 'loading', rooms: [] });
    setSelected(request);
  };

  useEffect(() => {
    if (selected?.status !== 'pending') return;
    let ignore = false;
    const loadRooms = async () => {
      try {
        let hostelId = selected.preferred_hostel_id?._id || selected.current_hostel_id?._id;
        if (!hostelId) {
          const { data } = await hostelAPI.list();
          hostelId = data.data[0]?._id;
        }
        const response = hostelId ? await roomAPI.list({ hostel_id: hostelId, status: 'available' }) : null;
        if (!ignore) setRoomChoices({ status: 'ready', rooms: response?.data.data ?? [] });
      } catch {
        if (!ignore) setRoomChoices({ status: 'error', rooms: [] });
      }
    };
    loadRooms();
    return () => { ignore = true; };
  }, [selected]);

  useEffect(() => {
    if (!selectedRoom) return;
    let ignore = false;
    roomAPI.beds(selectedRoom).then(r => {
      if (!ignore) setBeds(r.data.data.filter(b => !b.occupied));
    }).catch(() => { if (!ignore) toast.error('Could not load beds for this room'); });
    return () => { ignore = true; };
  }, [selectedRoom]);

  const handleApproveApp = async () => {
    setSaving(true);
    try {
      await roomRequestAPI.reviewApp(selected._id, {
        status: 'allocated',
        allocated_room_id: selectedRoom,
        allocated_bed_id:  selectedBed  || undefined,
        reviewed_at: new Date(),
      });
      toast.success('Application approved & room allocated');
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
      toast.success('Room change approved & completed');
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

  const handleVacateApp = async () => {
    if (!window.confirm('Are you sure you want to remove this room allocation and clear the application?')) return;
    setSaving(true);
    try {
      await roomRequestAPI.vacateApp(selected._id);
      toast.success('Room allocation removed and student can re-apply now');
      setSelected(null);
      fetchAll();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed to vacate'); }
    finally { setSaving(false); }
  };

  const isApp    = tab === 'applications';

  const pendingApps    = applications.filter(a => a.status === 'pending').length;
  const pendingChanges = changes.filter(c => c.status === 'pending').length;

  const rows = isApp ? applications : changes;
  const studentColumn = { key: 'student_id', label: 'Student', render: student => (
    <div>
      <p className="break-words text-sm font-semibold text-slate-900">{student?.user_id?.name || 'Student'}</p>
      <p className="break-words text-xs text-slate-600">{student?.reg_no}</p>
    </div>
  ) };
  const statusColumn = { key: 'status', label: 'Status', render: status => <StatusBadge status={status} /> };
  const detailColumns = isApp ? [
    { key: 'preferred_hostel_id', label: 'Preferred Hostel', render: h => h?.name || 'Not provided' },
    { key: 'preferred_room_type_id', label: 'Room Type', render: rt => rt?.name || 'Not provided' },
    { key: 'createdAt', label: 'Date', render: d => format(new Date(d), 'dd MMM yyyy') },
  ] : [
    { key: 'current_room_id', label: 'Current Room', render: r => r?.room_number || 'Not provided' },
    { key: 'preferred_room_id', label: 'Requested Room', render: r => r?.room_number || 'Any' },
    { key: 'reason', label: 'Reason', render: r => <span className="xl:block xl:max-w-xs xl:truncate">{r || 'Not provided'}</span> },
  ];
  const columns = [
    studentColumn,
    ...detailColumns.slice(0, 2),
    ...(isApp ? [statusColumn, detailColumns[2]] : [detailColumns[2], statusColumn]),
    { key: '_id', label: 'Actions', render: (_, row) => (
      <button type="button" onClick={() => openReview(row)} className="toolbar-control" aria-label="Review request">
        <Eye size={16} aria-hidden="true" />
      </button>
    ) },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Room Applications & Changes"
        subtitle="Review and process student room requests and allocations"
        action={
          <div className="flex space-x-3">
            {isRole('warden', 'college_admin', 'super_admin') && (
              <button
                onClick={handleRunAISmartAllocation}
                disabled={runningAI}
                className="flex items-center space-x-2 bg-gradient-to-r from-slate-600 to-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium shadow-sm hover:opacity-90 disabled:opacity-50"
              >
                <BedDouble size={16} />
                <span>{runningAI ? 'Assigning rooms...' : 'Assign rooms automatically'}</span>
              </button>
            )}
            <button onClick={fetchAll} className="p-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600">
              <RefreshCw size={18} />
            </button>
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-gray-200">
        <button
          onClick={() => { setTab('applications'); setSelected(null); }}
          aria-pressed={tab === 'applications'}
          className={`inline-flex items-center gap-2 whitespace-nowrap py-3 px-2 sm:px-6 font-medium text-sm border-b-2 transition-colors ${
            tab === 'applications' ? 'border-primary text-primary' : 'border-transparent text-slate-700 hover:text-slate-900'
          }`}
        >
          Applications {pendingApps > 0 && <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded-full text-xs">{pendingApps}</span>}
        </button>
        <button
          onClick={() => { setTab('changes'); setSelected(null); }}
          aria-pressed={tab === 'changes'}
          className={`inline-flex items-center gap-2 whitespace-nowrap py-3 px-2 sm:px-6 font-medium text-sm border-b-2 transition-colors ${
            tab === 'changes' ? 'border-primary text-primary' : 'border-transparent text-slate-700 hover:text-slate-900'
          }`}
        >
          Room changes {pendingChanges > 0 && <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded-full text-xs">{pendingChanges}</span>}
        </button>
      </div>

      {/* Filters */}
      <div className="flex space-x-4 items-center">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="input w-auto"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="allocated">Allocated</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Spinner /></div>
      ) : (
        <>
          <div className={rows.length ? 'hidden xl:block' : ''}>
            <Table columns={columns} data={rows} />
          </div>
          {rows.length > 0 && (
            <ul aria-label={isApp ? 'Room applications' : 'Room change requests'} className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white xl:hidden">
              {rows.map(row => (
                <li key={row._id} className="space-y-3 px-3.5 py-4 sm:px-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">{studentColumn.render(row.student_id)}</div>
                    <div className="shrink-0">{statusColumn.render(row.status)}</div>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                    {detailColumns.map(({ key, label, render }) => (
                      <div key={key} className={key === 'preferred_hostel_id' || key === 'reason' ? 'col-span-2 min-w-0' : 'min-w-0'}>
                        <dt className="text-xs text-slate-600">{label}</dt>
                        <dd className="break-words text-slate-900">{render(row[key])}</dd>
                      </div>
                    ))}
                  </dl>
                  <button type="button" onClick={() => openReview(row)} className="btn-secondary min-h-11">
                    <Eye size={16} aria-hidden="true" /> Review request
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {/* Review Modal */}
      {selected && (
        <Modal open={!!selected} onClose={() => setSelected(null)} title={isApp ? 'Review Room Application' : 'Review Room Change Request'} size="md">
          <div className="space-y-4">
            <div className="bg-gray-50 p-4 rounded-lg space-y-2 text-sm">
              <p><strong className="text-gray-700">Student:</strong> {selected.student_id?.user_id?.name} ({selected.student_id?.reg_no})</p>
              {isApp ? (
                <>
                  <p><strong className="text-gray-700">Preferred Hostel:</strong> {selected.preferred_hostel_id?.name || 'Any'}</p>
                  <p><strong className="text-gray-700">Room Type:</strong> {selected.preferred_room_type_id?.name || 'Any'}</p>
                  {selected.preferred_room_id?.room_number && <p><strong className="text-gray-700">Preferred Room:</strong> #{selected.preferred_room_id.room_number}</p>}
                  {selected.special_needs && <p><strong className="text-gray-700">Special Needs:</strong> {selected.special_needs}</p>}
                </>
              ) : (
                <>
                  <p><strong className="text-gray-700">Current Room:</strong> {selected.current_room_id?.room_number || 'Not provided'}</p>
                  <p><strong className="text-gray-700">Reason:</strong> {selected.reason}</p>
                </>
              )}
            </div>

            {selected.status === 'pending' && (
              <>
                <div className="space-y-3 pt-2 border-t border-gray-100">
                  <h4 className="font-semibold text-sm text-gray-800">Allocate Room & Bed</h4>
                  <FormField label="Assign Room">
                    <select
                      value={selectedRoom}
                      onChange={e => {
                        setSelectedRoom(e.target.value);
                        setSelectedBed('');
                        setBeds([]);
                      }}
                      disabled={saving || !roomChoices.rooms.length}
                      aria-describedby="assignment-room-hint"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="">Select Room...</option>
                      {roomChoices.rooms.map(r => (
                        <option key={r._id} value={r._id}>Room {r.room_number} (Capacity: {r.capacity}, Occupied: {r.occupied})</option>
                      ))}
                    </select>
                  </FormField>
                  <p id="assignment-room-hint" className="text-xs text-slate-600" role="status">
                    {roomChoices.status === 'loading' ? 'Loading available rooms…'
                      : roomChoices.status === 'error' ? 'Could not load rooms. Close and reopen this review to retry.'
                      : !roomChoices.rooms.length ? 'No rooms are available in this hostel.'
                      : 'Choose a room to enable approval.'}
                  </p>

                  {selectedRoom && (
                    <FormField label="Assign Bed">
                      <select
                        value={selectedBed}
                        onChange={e => setSelectedBed(e.target.value)}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                      >
                        <option value="">Select Bed...</option>
                        {beds.map(b => (
                          <option key={b._id} value={b._id}>Bed {b.bed_label}</option>
                        ))}
                      </select>
                    </FormField>
                  )}
                </div>

                <div className="space-y-2 pt-2">
                  <label className="text-sm font-medium text-gray-700">Rejection Reason (if rejecting)</label>
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={e => setRejectReason(e.target.value)}
                    placeholder="Reason for rejection..."
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-between items-center pt-4 border-t border-gray-100">
                  <div className="flex space-x-3 ml-auto">
                    <button
                      onClick={isApp ? handleRejectApp : handleRejectChange}
                      disabled={saving}
                      className="px-4 py-2 bg-red-50 text-red-600 rounded-lg text-sm font-medium hover:bg-red-100"
                    >
                      Reject
                    </button>
                    <button
                      onClick={isApp ? handleApproveApp : handleApproveChange}
                      disabled={saving || !selectedRoom}
                      className="btn-primary disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-700 disabled:hover:bg-slate-200"
                    >
                      <Check size={16} />
                      <span>{saving ? 'Processing...' : 'Approve & Allocate'}</span>
                    </button>
                  </div>
                </div>
              </>
            )}

            {selected.status !== 'pending' && (
              <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 text-xs text-blue-800 space-y-1">
                <p><strong>Status:</strong> <span className="capitalize">{selected.status?.replace(/_/g, ' ')}</span></p>
                {selected.status === 'rejected' && selected.rejection_reason && <p><strong>Reason:</strong> {selected.rejection_reason}</p>}
                {selected.new_room_id?.room_number && <p><strong>New Room:</strong> #{selected.new_room_id.room_number}</p>}
              </div>
            )}

            {isApp && selected.status === 'allocated' && (
              <div className="pt-4 border-t border-gray-100 flex justify-end">
                <button
                  onClick={handleVacateApp}
                  disabled={saving}
                  className="px-4 py-2 bg-orange-50 text-orange-600 rounded-lg text-sm font-medium hover:bg-orange-100"
                >
                  Vacate / Remove Allocation
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
