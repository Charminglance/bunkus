// Rooms.jsx
import React, { useState, useEffect } from 'react';
import { roomAPI, hostelAPI, campusAPI } from '../api';
import { PageHeader, Modal, Table, StatusBadge, FormField, Spinner, EmptyState } from '../components/common/UI';
import { BedDouble, Plus, Filter } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Rooms() {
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
    roomAPI.list(params)
      .then(r => setRooms(r.data.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchRooms(); }, [hostelFilter, statusFilter]);
  useEffect(() => {
    hostelAPI.list().then(r => setHostels(r.data.data));
    hostelAPI.getRoomTypes().then(r => setRoomTypes(r.data.data));
  }, []);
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
      toast.success('Room created with beds!');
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

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader title="Rooms & Beds" subtitle={`${rooms.length} rooms · ${occupied}/${total} occupied`}
        actions={<button onClick={() => setShowAdd(true)} className="btn-primary"><Plus size={16} /> Add Room</button>} />

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Beds', value: total, color: 'bg-purple-100 text-purple-700' },
          { label: 'Occupied', value: occupied, color: 'bg-rose-100 text-rose-700' },
          { label: 'Vacant', value: total - occupied, color: 'bg-green-100 text-green-700' },
          { label: 'Occupancy', value: `${total ? ((occupied / total) * 100).toFixed(0) : 0}%`, color: 'bg-blue-100 text-blue-700' },
        ].map(s => (
          <div key={s.label} className="card text-center">
            <p className={`text-2xl font-bold ${s.color} rounded-xl px-3 py-1 inline-block mb-1`}>{s.value}</p>
            <p className="text-xs text-gray-500">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card flex gap-3 flex-wrap">
        <select className="input max-w-xs" value={hostelFilter} onChange={e => setHostelFilter(e.target.value)}>
          <option value="">All Hostels</option>
          {hostels.map(h => <option key={h._id} value={h._id}>{h.name}</option>)}
        </select>
        <select className="input max-w-xs" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All Status</option>
          {['available','full','maintenance','reserved'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Room Grid */}
      {loading ? <div className="flex justify-center py-16"><Spinner /></div> :
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {rooms.map(room => (
            <div key={room._id} className="card hover:shadow-card-hover transition-shadow cursor-pointer">
              <div className="flex items-center justify-between mb-2">
                <p className="font-bold text-gray-800 text-base">#{room.room_number}</p>
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${statusColor[room.status] || 'bg-gray-100 text-gray-600'}`}>
                  {room.status}
                </span>
              </div>
              <p className="text-xs text-gray-500">{room.hostel_id?.name}</p>
              <p className="text-xs text-gray-400">{room.block_id?.name} · Floor {room.floor_no}</p>
              <p className="text-xs text-gray-500 mt-1">{room.room_type_id?.name}</p>
              {/* Bed dots */}
              <div className="flex gap-1.5 mt-2.5">
                {Array.from({ length: room.capacity }).map((_, i) => (
                  <div key={i} className={`w-4 h-4 rounded-full border-2 ${i < room.occupied ? 'bg-rose-400 border-rose-300' : 'bg-green-100 border-green-300'}`} title={i < room.occupied ? 'Occupied' : 'Free'} />
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-1.5">{room.occupied}/{room.capacity} occupied</p>
            </div>
          ))}
        </div>
      }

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
              <select className="input" value={form.floor_id} onChange={e => set('floor_id', e.target.value)}>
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
