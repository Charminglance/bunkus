// Rooms.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { roomAPI, hostelAPI, campusAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Modal, Table, StatusBadge, FormField, Spinner, EmptyState } from '../components/common/UI';
import { BedDouble, Plus, Filter, Users, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Rooms() {
  const navigate = useNavigate();
  const { selectedCollegeId } = useAuth();
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [hostels, setHostels] = useState([]);
  const [roomTypes, setRoomTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hostelFilter, setHostelFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ hostel_id:'', block_id:'', floor_id:'', room_type_id:'', room_number:'', capacity:2, floor_no:0 });
  const [blocks, setBlocks] = useState([]);
  const [floors, setFloors] = useState([]);
  const [saving, setSaving] = useState(false);

  const fetchRooms = () => {
    setLoading(true);
    const params = {};
    if (hostelFilter) params.hostel_id = hostelFilter;
    if (statusFilter) params.status = statusFilter;
    if (selectedCollegeId) params.college_id = selectedCollegeId;
    roomAPI.list(params)
      .then(r => setRooms(r.data.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchRooms(); }, [hostelFilter, statusFilter, selectedCollegeId]);
  useEffect(() => {
    const scope = selectedCollegeId ? { college_id: selectedCollegeId } : undefined;
    hostelAPI.list(scope).then(r => setHostels(r.data.data));
    hostelAPI.getRoomTypes(scope).then(r => setRoomTypes(r.data.data));
  }, [selectedCollegeId]);

  // Reset the hostel filter when the chosen college changes.
  useEffect(() => { setHostelFilter(''); }, [selectedCollegeId]);
  useEffect(() => {
    if (form.hostel_id) hostelAPI.getBlocks(form.hostel_id).then(r => setBlocks(r.data.data));
  }, [form.hostel_id]);
  useEffect(() => {
    if (form.block_id) hostelAPI.getFloors(form.block_id).then(r => setFloors(r.data.data));
  }, [form.block_id]);

  const handleAdd = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await roomAPI.create(form);
      toast.success('Room created with beds');
      setShowAdd(false);
      fetchRooms();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setSaving(false); }
  };

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const statusColor = { available: 'bg-green-100 text-green-700', full: 'bg-red-100 text-red-700', maintenance: 'bg-gray-100 text-gray-600', reserved: 'bg-yellow-100 text-yellow-700' };

  // Occupancy summary
  const total = rooms.reduce((a, r) => a + r.capacity, 0);
  const occupied = rooms.reduce((a, r) => a + r.occupied, 0);
  const occupancy = total ? Math.min(100, Math.round(occupied / total * 100)) : 0;

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Rooms & Beds" subtitle={`${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'} · ${occupied}/${total} occupied`}
        actions={<button onClick={() => setShowAdd(true)} className="btn-primary"><Plus size={16} /> Add Room</button>} />

      <section className="card grid gap-4 lg:grid-cols-[1fr_auto] lg:items-center" aria-label="Bed occupancy and room filters">
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">Bed occupancy</p>
            <p className="text-xs tabular-nums text-slate-600">{occupied} occupied · {Math.max(0, total - occupied)} vacant</p>
          </div>
          <div className="capacity-track mt-3" role="progressbar" aria-label="Bed occupancy" aria-valuenow={occupancy}>
            <span style={{ width: `${occupancy}%` }} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select aria-label="Filter by hostel" className="input min-w-0" value={hostelFilter} onChange={e => setHostelFilter(e.target.value)}>
            <option value="">All hostels</option>
            {hostels.map(h => <option key={h._id} value={h._id}>{h.name}</option>)}
          </select>
          <select aria-label="Filter by room status" className="input min-w-0 capitalize" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            {['available','full','maintenance','reserved'].map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </section>

      {/* Room Grid */}
      {loading ? <div className="flex justify-center py-10"><Spinner /></div> : rooms.length === 0
        ? <p role="status" className="card text-sm text-slate-600">No rooms match these filters.</p> :
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {rooms.map(room => (
            <button type="button"
              key={room._id}
              onClick={() => setSelectedRoom(room)}
              className="room-tile"
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-base font-bold text-slate-900">#{room.room_number}</span>
                <span className={`badge capitalize ${statusColor[room.status] || 'bg-slate-100 text-slate-700'}`}>{room.status}</span>
              </span>
              <span className="text-xs text-slate-600">{[room.hostel_id?.name, room.block_id?.name, `Floor ${room.floor_no}`].filter(Boolean).join(' · ')}</span>
              {room.room_type_id?.name && <span className="text-xs text-slate-600">{room.room_type_id.name}</span>}
              <span className="capacity-track mt-1" aria-hidden="true">
                <span style={{ width: `${room.capacity ? Math.min(100, room.occupied / room.capacity * 100) : 0}%` }} />
              </span>
              <span className="flex items-center justify-between gap-1 text-xs font-medium text-slate-600">
                {room.occupied} of {room.capacity} occupied <ArrowRight size={13} aria-hidden="true" />
              </span>
              {room.occupants?.length > 0 && (
                <span className="block space-y-0.5 border-t border-slate-100 pt-2">
                  {room.occupants.slice(0, 2).map(o => (
                    <span key={o._id} className="block break-words text-[11px] text-slate-600">{o.name} ({o.reg_no})</span>
                  ))}
                  {room.occupants.length > 2 && (
                    <span className="block text-[11px] text-slate-600">+{room.occupants.length - 2} more</span>
                  )}
                </span>
              )}
            </button>
          ))}
        </div>
      }

      {/* Room Detail Modal */}
      <Modal open={!!selectedRoom} onClose={() => setSelectedRoom(null)} title={selectedRoom ? `Room #${selectedRoom.room_number}` : 'Room'} size="md">
        {selectedRoom && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-slate-50 rounded-xl p-3"><p className="text-xs text-gray-400">Hostel</p><p className="font-semibold">{selectedRoom.hostel_id?.name || 'Not provided'}</p></div>
              <div className="bg-slate-50 rounded-xl p-3"><p className="text-xs text-gray-400">Block / Floor</p><p className="font-semibold">{selectedRoom.block_id?.name || 'Not provided'} · Floor {selectedRoom.floor_no}</p></div>
              <div className="bg-slate-50 rounded-xl p-3"><p className="text-xs text-gray-400">Room Type</p><p className="font-semibold">{selectedRoom.room_type_id?.name || 'Not provided'}</p></div>
              <div className="bg-slate-50 rounded-xl p-3"><p className="text-xs text-gray-400">Occupancy</p><p className="font-semibold">{selectedRoom.occupied}/{selectedRoom.capacity} · <span className="capitalize">{selectedRoom.status}</span></p></div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-gray-800 mb-2 flex items-center gap-1.5"><Users size={15} /> Occupants ({selectedRoom.occupants?.length || 0})</h4>
              {!selectedRoom.occupants?.length ? (
                <p className="text-sm text-gray-400 bg-gray-50 rounded-xl p-4 text-center">No students in this room</p>
              ) : (
                <div className="space-y-2">
                  {selectedRoom.occupants.map(o => (
                    <div key={o._id} className="flex items-center justify-between gap-3 bg-gray-50 rounded-xl p-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-400 to-teal-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                          {o.name?.charAt(0)?.toUpperCase() || '?'}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-800 truncate">{o.name || 'Unknown'}</p>
                          <p className="text-xs text-gray-400">
                            {o.reg_no}{o.bed_label ? ` · Bed ${o.bed_label}` : ''}{o.department ? ` · ${o.department}` : ''}{o.year ? ` · ${o.year}` : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => { setSelectedRoom(null); navigate(`/students/${o._id}`); }}
                        className="btn-secondary py-1.5 px-3 text-xs flex-shrink-0"
                      >
                        Details <ArrowRight size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Add Room Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add New Room" size="md">
        <form onSubmit={handleAdd} className="space-y-4">
          <FormField label="Hostel" required>
            <select className="input" required value={form.hostel_id} onChange={e => set('hostel_id', e.target.value)}>
              <option value="">Select Hostel</option>
              {hostels.map(h => <option key={h._id} value={h._id}>{h.name}</option>)}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Block" required>
              <select className="input" required value={form.block_id} onChange={e => set('block_id', e.target.value)}>
                <option value="">Select Block</option>
                {blocks.map(b => <option key={b._id} value={b._id}>{b.name}</option>)}
              </select>
            </FormField>
            <FormField label="Floor">
              <select className="input" value={form.floor_id} onChange={e => { const f = floors.find(x => x._id === e.target.value); setForm(fm => ({ ...fm, floor_id: e.target.value, floor_no: f?.floor_no ?? 0 })); }}>
                <option value="">Select Floor</option>
                {floors.map(f => <option key={f._id} value={f._id}>Floor {f.floor_no}</option>)}
              </select>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Room Number" required>
              <input className="input" required value={form.room_number} onChange={e => set('room_number', e.target.value)} placeholder="101" />
            </FormField>
            <FormField label="Capacity">
              <input className="input" type="number" min={1} max={10} value={form.capacity} onChange={e => set('capacity', parseInt(e.target.value))} />
            </FormField>
          </div>
          <FormField label="Room Type">
            <select className="input" value={form.room_type_id} onChange={e => set('room_type_id', e.target.value)}>
              <option value="">Select Type</option>
              {roomTypes.map(t => <option key={t._id} value={t._id}>{t.name} (₹{t.default_fee})</option>)}
            </select>
          </FormField>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? <Spinner size="sm" /> : <Plus size={15} />} Create Room</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
