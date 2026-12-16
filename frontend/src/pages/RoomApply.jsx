import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { roomRequestAPI, hostelAPI, roomAPI } from '../api';
import { PageHeader, FormField, Spinner } from '../components/common/UI';
import { BedDouble, ArrowLeft, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';

export default function RoomApply() {
  const navigate = useNavigate();
  const [hostels, setHostels]     = useState([]);
  const [rooms,   setRooms]       = useState([]);
  const [step,    setStep]        = useState(1); // 1=hostel, 2=room, 3=details
  const [form, setForm] = useState({
    preferred_hostel_id: '', preferred_room_id: '',
    academic_year: '', joining_date: '', special_needs: '', roommate_preference: ''
  });
  const [saving,     setSaving]     = useState(false);
  const [submitted,  setSubmitted]  = useState(false);

  useEffect(() => { hostelAPI.list().then(r => setHostels(r.data.data)).catch(() => {}); }, []);

  useEffect(() => {
    if (form.preferred_hostel_id) {
      roomAPI.list({ hostel_id: form.preferred_hostel_id, status: 'available' })
        .then(r => setRooms(r.data.data));
    }
  }, [form.preferred_hostel_id]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async () => {
    if (!form.preferred_hostel_id) return toast.error('Select a hostel');
    setSaving(true);
    try {
      await roomRequestAPI.submitApp(form);
      setSubmitted(true);
      toast.success('Room application submitted! Warden will review and allocate.');
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  if (submitted) return (
    <div className="max-w-md mx-auto text-center py-20 animate-fade-in">
      <div className="w-20 h-20 bg-green-100 rounded-3xl flex items-center justify-center mx-auto mb-5">
        <CheckCircle size={40} className="text-green-500" />
      </div>
      <h2 className="text-xl font-display font-bold text-gray-800 mb-2">Application Submitted!</h2>
      <p className="text-gray-500 mb-6">The warden will review your application and allocate a room. You'll receive a notification once processed.</p>
      <button onClick={() => navigate('/dashboard')} className="btn-primary mx-auto">Back to Dashboard</button>
    </div>
  );

  const selectedHostel = hostels.find(h => h._id === form.preferred_hostel_id);
  const selectedRoom   = rooms.find(r => r._id === form.preferred_room_id);

  return (
    <div className="animate-fade-in space-y-5 max-w-2xl mx-auto">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="btn-secondary py-2 px-3"><ArrowLeft size={16} /></button>
        <div>
          <h1 className="text-xl font-display font-bold text-gray-900">Apply for a Room</h1>
          <p className="text-sm text-gray-500">Select your hostel and room preference</p>
        </div>
      </div>

      {/* Progress — 3 steps only */}
      <div className="flex gap-2 items-center">
        {[['1','Hostel'], ['2','Room'], ['3','Details']].map(([n, l]) => (
          <React.Fragment key={n}>
            <div className={`flex items-center gap-1.5 ${parseInt(n) <= step ? 'text-primary-600' : 'text-gray-300'}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold transition-all ${parseInt(n) <= step ? 'bg-primary-600 text-white shadow' : 'bg-gray-100 text-gray-400'}`}>{n}</div>
              <span className="text-sm font-medium hidden sm:block">{l}</span>
            </div>
            {n !== '3' && <div className={`flex-1 h-0.5 transition-all ${parseInt(n) < step ? 'bg-primary-400' : 'bg-gray-200'}`} />}
          </React.Fragment>
        ))}
      </div>

      {/* Step 1: Hostel */}
      {step === 1 && (
        <div className="card space-y-4">
          <h3 className="font-semibold text-gray-800">Choose a Hostel</h3>
          {hostels.length === 0 && <p className="text-gray-400 text-center py-8 text-sm">No hostels available. Contact the admin.</p>}
          <div className="grid grid-cols-1 gap-3">
            {hostels.map(h => (
              <button key={h._id}
                onClick={() => { set('preferred_hostel_id', h._id); set('preferred_room_id', ''); setStep(2); }}
                className={`p-4 rounded-xl border-2 text-left transition-all hover:border-primary-400 ${form.preferred_hostel_id === h._id ? 'border-primary-500 bg-purple-50' : 'border-gray-200'}`}>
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
            <h3 className="font-semibold text-gray-800">Available Rooms — {selectedHostel?.name}</h3>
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
                  className={`p-3 rounded-xl border-2 text-center transition-all text-xs hover:border-primary-400 ${form.preferred_room_id === room._id ? 'border-primary-500 bg-purple-50' : 'border-gray-200'}`}>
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
            <button onClick={() => setStep(1)} className="btn-secondary">← Back</button>
            <button onClick={() => setStep(3)} className="btn-primary">
              {form.preferred_room_id ? `Continue with Room #${selectedRoom?.room_number}` : 'Continue without preference →'}
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Details */}
      {step === 3 && (
        <div className="card space-y-4">
          <h3 className="font-semibold text-gray-800">Additional Details</h3>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Academic Year">
              <input className="input" value={form.academic_year} onChange={e => set('academic_year', e.target.value)} placeholder="2024-25" />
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
          <div className="bg-purple-50 rounded-xl p-4 space-y-1 text-sm border border-purple-100">
            <p className="font-semibold text-gray-800 mb-2">Application Summary</p>
            <p><strong>Hostel:</strong> {selectedHostel?.name}</p>
            {selectedRoom
              ? <p><strong>Room:</strong> #{selectedRoom.room_number} ({selectedRoom.room_type_id?.name}) — {selectedRoom.capacity - selectedRoom.occupied} beds free</p>
              : <p className="text-gray-400">Room: Warden will assign</p>
            }
            <p className="text-xs text-gray-400 mt-2">The warden will review and confirm your allocation. You'll be notified.</p>
          </div>

          <div className="flex gap-3 justify-between pt-2">
            <button onClick={() => setStep(2)} className="btn-secondary">← Back</button>
            <button onClick={handleSubmit} disabled={saving} className="btn-primary">
              {saving ? <Spinner size="sm" /> : <BedDouble size={15} />} Submit Application
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
