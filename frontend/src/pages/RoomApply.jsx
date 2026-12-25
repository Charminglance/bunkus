import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { roomRequestAPI, hostelAPI, roomAPI, studentAPI } from '../api';
import { ProfileGateNotice, useProfileGate } from '../components/common/ProfileGate';
import { PageHeader, FormField, Spinner } from '../components/common/UI';
import { Meteors } from '../components/magicui/meteors';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { BedDouble, ArrowLeft, ArrowRight, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { ACADEMIC_YEARS, CURRENT_ACADEMIC_YEAR, withCurrent } from '../constants/options';

export default function RoomApply() {
  const navigate = useNavigate();
  const location = useLocation();
  const isChange = location.pathname.includes('/change');
  const { canProceed, handleProfileError } = useProfileGate();
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [hostels, setHostels]     = useState([]);
  const [rooms,   setRooms]       = useState([]);
  const [step,    setStep]        = useState(isChange ? 3 : 1); // 1=hostel, 2=room, 3=details
  const [currentRoom, setCurrentRoom] = useState(null);
  const [form, setForm] = useState({
    preferred_hostel_id: '', preferred_room_id: '',
    academic_year: CURRENT_ACADEMIC_YEAR, joining_date: '', special_needs: '', roommate_preference: '',
    reason: ''
  });
  const [saving,     setSaving]     = useState(false);
  const [submitted,  setSubmitted]  = useState(false);
  const [requestState, setRequestState] = useState({ loading: true });
  const [statusRetry, setStatusRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setRequestState({ loading: true });
    const request = isChange
      ? roomRequestAPI.listChanges({ status: 'pending' })
      : roomRequestAPI.listApps();
    request.then(({ data }) => {
      const pending = data.data.find(item => ['pending', 'approved', 'waitlisted'].includes(item.status));
      if (active) setRequestState({ pending });
    }).catch(() => {
      if (active) setRequestState({ error: true });
    });
    return () => { active = false; };
  }, [isChange, statusRetry]);

  useEffect(() => {
    if (isChange) {
      studentAPI.me().then(r => setCurrentRoom(r.data.data)).catch(() => {});
    }
  }, [isChange]);

  useEffect(() => { hostelAPI.list().then(r => setHostels(r.data.data)).catch(() => {}); }, []);

  useEffect(() => {
    if (form.preferred_hostel_id) {
      roomAPI.list({ hostel_id: form.preferred_hostel_id, status: 'available' })
        .then(r => setRooms(r.data.data));
    }
  }, [form.preferred_hostel_id]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async () => {
    if (requestState.loading || requestState.error || requestState.pending || saving) return;
    if (!canProceed()) return;
    if (isChange) {
      if (!form.reason.trim()) return toast.error('Enter a reason for the room change');
      setSaving(true);
      try {
        await roomRequestAPI.submitChange({
          reason: form.reason,
          preferred_hostel_id: form.preferred_hostel_id || undefined,
          preferred_room_id: form.preferred_room_id || undefined,
        });
        setSubmitted(true);
        toast.success('Room change request sent to the warden');
      } catch (err) { if (!handleProfileError(err)) toast.error(err.response?.data?.message || 'Failed'); }
      finally { setSaving(false); }
      return;
    }
    if (!form.preferred_hostel_id) return toast.error('Select a hostel');
    setSaving(true);
    try {
      await roomRequestAPI.submitApp(form);
      setSubmitted(true);
      toast.success('Room application sent to the warden');
    } catch (err) { if (!handleProfileError(err)) toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  if (submitted) return (
    <div className="relative isolate overflow-hidden rounded-3xl">
      {!reduceMotion && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <Meteors number={12} minDelay={0.15} maxDelay={0.7}
            minDuration={2} maxDuration={4} angle={42} className="room-submit-meteor" />
        </div>
      )}
      <div className="relative max-w-md mx-auto text-center px-4 py-20 animate-fade-in">
        <div className="w-20 h-20 bg-green-100 rounded-3xl flex items-center justify-center mx-auto mb-5">
          <CheckCircle size={40} className="text-green-500" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-display font-bold text-gray-800 mb-2">{isChange ? 'Change Request Submitted!' : 'Application Submitted!'}</h2>
        <p className="text-gray-500 mb-6">{isChange ? 'The warden will review your room change request. You will get a notification when it is processed.' : 'The warden will review your application and allocate a room. You\'ll receive a notification once processed.'}</p>
        <button onClick={() => navigate('/dashboard')} className="btn-primary mx-auto">Back to Dashboard</button>
      </div>
    </div>
  );

  if (requestState.loading || requestState.error || requestState.pending) {
    return (
      <div className="space-y-5 max-w-2xl mx-auto">
        <PageHeader title={isChange ? 'Room change request' : 'Room application'} />
        <div className="card space-y-3" role="status">
          {requestState.loading && <p>Checking for an existing request…</p>}
          {requestState.error && <>
            <p>We couldn’t check your application status.</p>
            <button type="button" className="btn-secondary" onClick={() => setStatusRetry(count => count + 1)}>Try again</button>
          </>}
          {requestState.pending && <>
            <p className="font-semibold">Your request is awaiting review.</p>
            {requestState.pending.preferred_hostel_id?.name && <p>{requestState.pending.preferred_hostel_id.name}</p>}
            <button type="button" className="btn-secondary" onClick={() => navigate('/dashboard')}>Back to dashboard</button>
          </>}
        </div>
      </div>
    );
  }

  const selectedHostel = hostels.find(h => h._id === form.preferred_hostel_id);
  const selectedRoom   = rooms.find(r => r._id === form.preferred_room_id);

  return (
    <div className="animate-fade-in space-y-5 max-w-2xl mx-auto">
      <PageHeader title={isChange ? 'Request a room change' : 'Apply for a room'}
        subtitle={isChange ? 'Tell the warden why you want to move' : 'Choose a hostel and an optional room preference'}
        actions={<button type="button" onClick={() => navigate(-1)} className="btn-secondary px-3 py-2"><ArrowLeft size={16} aria-hidden="true" /> Back</button>} />

      <ProfileGateNotice action={isChange ? 'room change requests' : 'room applications'} />

      {isChange && (
        <div className="card">
          <h3 className="font-semibold text-gray-800 mb-2">Current Room</h3>
          {currentRoom?.room_id ? (
            <p className="text-sm text-gray-600">
              {currentRoom.hostel_id?.name || 'Hostel'} · Room <strong>{currentRoom.room_id?.room_number || 'Not provided'}</strong>
              {currentRoom.bed_id?.bed_label ? ` · Bed ${currentRoom.bed_id.bed_label}` : ''}
            </p>
          ) : currentRoom ? (
            <p className="text-sm text-red-600">You do not have a room allocated. You cannot request a change without a room.</p>
          ) : (
            <p className="text-sm text-gray-400">Loading current room...</p>
          )}
        </div>
      )}

      {/* Application progress */}
      <ol className="room-application-steps" aria-label="Application progress">
        {['Hostel', 'Room', 'Details'].map((label, index) => (
          <li key={label} aria-current={index + 1 === step ? 'step' : undefined} data-complete={index + 1 < step}>
            <span aria-hidden="true">{index + 1}</span>{label}
          </li>
        ))}
      </ol>

      {/* Step 1: Hostel */}
      {step === 1 && (
        <div className="card space-y-4">
          <h3 className="font-semibold text-gray-800">Choose a Hostel</h3>
          {hostels.length === 0 && <p className="text-gray-400 text-center py-8 text-sm">No hostels available. Contact the admin.</p>}
          <div className="grid grid-cols-1 gap-3">
            {hostels.map(h => (
              <button key={h._id}
                onClick={() => { if (!canProceed()) return; set('preferred_hostel_id', h._id); set('preferred_room_id', ''); setStep(2); }}
                className={`p-4 rounded-xl border-2 text-left transition-all hover:border-primary-400 ${form.preferred_hostel_id === h._id ? 'border-primary-500 bg-slate-50' : 'border-gray-200'}`}>
                <p className="font-semibold text-gray-800">{h.name}</p>
                <p className="text-xs text-gray-500 capitalize mt-0.5">{h.gender} hostel · Capacity: {h.total_capacity}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Step 2: Room */}
      {step === 2 && (
        <div className="card space-y-4">
          <div>
            <h3 className="font-semibold text-gray-800">Available rooms in {selectedHostel?.name}</h3>
            <p className="text-xs text-gray-400 mt-0.5">Select a specific room, or skip to let the warden assign one</p>
          </div>

          {rooms.length === 0 && (
            <div className="text-center py-8">
              <BedDouble size={32} className="mx-auto text-gray-200 mb-2" />
              <p className="text-gray-400 text-sm">No available rooms in this hostel right now</p>
            </div>
          )}

          {rooms.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto">
              {rooms.map(room => (
                <button key={room._id}
                  onClick={() => set('preferred_room_id', room._id)}
                  className={`p-3 rounded-xl border-2 text-center transition-all text-xs hover:border-primary-400 ${form.preferred_room_id === room._id ? 'border-primary-500 bg-slate-50' : 'border-gray-200'}`}>
                  <p className="font-bold text-gray-800 text-sm">#{room.room_number}</p>
                  <p className="text-gray-500 mt-0.5">{room.room_type_id?.name}</p>
                  <p className="text-green-600 font-semibold mt-0.5">{room.capacity - room.occupied} free</p>
                  {room.room_type_id?.default_fee && (
                    <p className="text-primary-600 font-medium">₹{room.room_type_id.default_fee?.toLocaleString('en-IN')}</p>
                  )}
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-3 justify-between pt-2">
            <button onClick={() => setStep(1)} className="btn-secondary"><ArrowLeft size={15} aria-hidden="true" /> Back</button>
            <button onClick={() => { if (canProceed()) setStep(3); }} className="btn-primary">
              {form.preferred_room_id ? `Continue with Room #${selectedRoom?.room_number}` : <>Continue without preference <ArrowRight size={15} aria-hidden="true" /></>}
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Details */}
      {step === 3 && (
        <div className="card space-y-4">
          <h3 className="font-semibold text-gray-800">Additional Details</h3>
          {isChange && (
            <FormField label="Reason for Change" required>
              <textarea className="input" rows={3} value={form.reason} onChange={e => set('reason', e.target.value)} placeholder="Why do you want to change your room?" />
            </FormField>
          )}
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Academic Year">
              <select className="input" value={form.academic_year} onChange={e => set('academic_year', e.target.value)}>
                <option value="">Select Academic Year</option>
                {withCurrent(ACADEMIC_YEARS, form.academic_year).map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </FormField>
            <FormField label="Expected Joining Date">
              <input className="input" type="date" value={form.joining_date} onChange={e => set('joining_date', e.target.value)} />
            </FormField>
          </div>
          <FormField label="Medical / Special Needs">
            <textarea className="input" rows={2} value={form.special_needs} onChange={e => set('special_needs', e.target.value)} placeholder="Any medical or physical requirements..." />
          </FormField>
          <FormField label="Preferred Roommate (Reg No., optional)">
            <input className="input" value={form.roommate_preference} onChange={e => set('roommate_preference', e.target.value)} placeholder="Roommate's registration number" />
          </FormField>

          {/* Summary */}
          <div className="bg-slate-50 rounded-xl p-4 space-y-1 text-sm border border-slate-100">
            <p className="font-semibold text-gray-800 mb-2">{isChange ? 'Change Request Summary' : 'Application Summary'}</p>
            <p><strong>Hostel:</strong> {selectedHostel?.name}</p>
            {selectedRoom
              ? <p><strong>Room:</strong> #{selectedRoom.room_number} ({selectedRoom.room_type_id?.name}). {selectedRoom.capacity - selectedRoom.occupied} beds free.</p>
              : <p className="text-gray-400">Room: Warden will assign</p>
            }
            <p className="text-xs text-gray-400 mt-2">{isChange ? 'The warden will review your change request. You will be notified.' : 'The warden will review and confirm your allocation. You\'ll be notified.'}</p>
          </div>

          <div className="flex flex-wrap gap-3 justify-between pt-2">
            <button onClick={() => setStep(2)} className="btn-secondary whitespace-nowrap">Back</button>
            <button onClick={handleSubmit} disabled={saving} className="btn-primary whitespace-nowrap">
              {saving ? <Spinner size="sm" /> : <BedDouble size={15} />} {isChange ? 'Submit Change Request' : 'Submit Application'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
