import React, { useState, useEffect } from 'react';
import { outingAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Spinner, StatusBadge } from '../components/common/UI';
import { MapPin, Navigation, CheckCircle, Clock, Users, AlertCircle } from 'lucide-react';
import { format, differenceInMinutes } from 'date-fns';
import toast from 'react-hot-toast';

export default function StaffPortal() {
  const { user } = useAuth();
  const [outings, setOutings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('incoming');

  const fetch = () => {
    setLoading(true);
    outingAPI.list({ status: tab === 'incoming' ? 'out' : 'returned' })
      .then(r => setOutings(r.data.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, [tab]);

  const handleArrive = async (id) => {
    try {
      await outingAPI.staffArrive(id, { notes: '' });
      toast.success('Arrival marked!');
      fetch();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };

  const handleDepart = async (id) => {
    try {
      await outingAPI.staffDepart(id, { notes: '' });
      toast.success('Departure marked!');
      fetch();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };

  const incoming   = outings.filter(o => o.status === 'out' && !o.staff_arrival_time);
  const present    = outings.filter(o => o.status === 'out' && o.staff_arrival_time && !o.staff_departure_time);
  const departed   = outings.filter(o => o.staff_departure_time || o.status === 'returned');

  return (
    <div className="animate-fade-in space-y-5 max-w-3xl mx-auto">
      <PageHeader title="Staff Verification Portal"
        subtitle="Track and verify student visits to your location" />

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Incoming', val: incoming.length,  color: 'bg-yellow-50 text-yellow-700', icon: Clock },
          { label: 'Present',  val: present.length,   color: 'bg-green-50 text-green-700',   icon: Users },
          { label: 'Departed', val: departed.length,  color: 'bg-gray-50 text-gray-600',     icon: Navigation },
        ].map(s => (
          <div key={s.label} className={`card text-center ${s.color} rounded-2xl`}>
            <s.icon size={20} className="mx-auto mb-1 opacity-70" />
            <p className="text-2xl font-bold">{s.val}</p>
            <p className="text-xs font-medium">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 bg-white rounded-2xl p-1.5 border border-purple-100 w-fit">
        {[{ id: 'incoming', label: '⏳ Incoming' }, { id: 'history', label: '📋 Today\'s History' }].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-5 py-2 rounded-xl text-sm font-medium transition-all ${tab === t.id ? 'bg-primary-600 text-white shadow' : 'text-gray-600 hover:bg-purple-50'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <div className="space-y-3">
          {/* Incoming — needs arrival mark */}
          {tab === 'incoming' && (
            <>
              {incoming.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-yellow-700 uppercase tracking-wider flex items-center gap-2">
                    <AlertCircle size={14} /> Expected Arrivals
                  </h3>
                  {incoming.map(o => (
                    <div key={o._id} className="card border-l-4 border-yellow-400">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          <p className="font-semibold text-gray-800">{o.student_id?.user_id?.name}</p>
                          <p className="text-xs text-gray-400">{o.student_id?.reg_no}</p>
                          <p className="text-sm text-gray-600 mt-1">{o.purpose}</p>
                          <div className="flex items-center gap-3 mt-2 text-xs text-gray-500">
                            <span>Expected: {format(new Date(o.expected_out), 'HH:mm')}</span>
                            <span>Return by: {format(new Date(o.expected_return), 'HH:mm')}</span>
                            <span className="font-medium text-primary-600">{differenceInMinutes(new Date(o.expected_return), new Date(o.expected_out))} min allowed</span>
                          </div>
                        </div>
                        <button onClick={() => handleArrive(o._id)} className="btn-primary py-2 text-xs flex-shrink-0">
                          <MapPin size={13} /> Mark Arrived
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Present — needs departure mark */}
              {present.length > 0 && (
                <div className="space-y-3 mt-4">
                  <h3 className="text-xs font-bold text-green-700 uppercase tracking-wider flex items-center gap-2">
                    <CheckCircle size={14} /> Currently Present
                  </h3>
                  {present.map(o => {
                    const arrivedAt  = new Date(o.staff_arrival_time);
                    const minutesSince = differenceInMinutes(new Date(), arrivedAt);
                    const isOverdue  = new Date() > new Date(o.expected_return);
                    return (
                      <div key={o._id} className={`card border-l-4 ${isOverdue ? 'border-red-400' : 'border-green-400'}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-gray-800">{o.student_id?.user_id?.name}</p>
                              {isOverdue && <span className="badge badge-red text-xs">Overdue</span>}
                            </div>
                            <p className="text-xs text-gray-400">{o.student_id?.reg_no}</p>
                            <p className="text-sm text-gray-600 mt-1">{o.purpose}</p>
                            <div className="flex items-center gap-3 mt-2 text-xs">
                              <span className="text-green-600">Arrived: {format(arrivedAt, 'HH:mm')}</span>
                              <span className={isOverdue ? 'text-red-600 font-semibold' : 'text-gray-500'}>
                                Here for {minutesSince} min
                              </span>
                              <span className="text-gray-400">Must leave by {format(new Date(o.expected_return), 'HH:mm')}</span>
                            </div>
                          </div>
                          <button onClick={() => handleDepart(o._id)} className="btn-secondary py-2 text-xs flex-shrink-0">
                            <Navigation size={13} /> Mark Departed
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {incoming.length === 0 && present.length === 0 && (
                <div className="card text-center py-12">
                  <CheckCircle size={36} className="mx-auto text-green-300 mb-3" />
                  <p className="text-gray-500 font-medium">No students expected right now</p>
                  <p className="text-xs text-gray-400 mt-1">Approved outing students will appear here when they are en route</p>
                </div>
              )}
            </>
          )}

          {/* History */}
          {tab === 'history' && (
            <div className="space-y-2">
              {departed.length === 0 && (
                <div className="card text-center py-12">
                  <p className="text-gray-400">No departed students today</p>
                </div>
              )}
              {departed.map(o => (
                <div key={o._id} className="card flex items-center gap-3">
                  <CheckCircle size={20} className="text-green-400 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-800">{o.student_id?.user_id?.name}</p>
                    <p className="text-xs text-gray-400">{o.purpose}</p>
                  </div>
                  <div className="text-right text-xs text-gray-500 flex-shrink-0">
                    <p>In: {o.staff_arrival_time && format(new Date(o.staff_arrival_time), 'HH:mm')}</p>
                    <p>Out: {o.staff_departure_time && format(new Date(o.staff_departure_time), 'HH:mm')}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
