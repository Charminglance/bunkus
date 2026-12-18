import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../context/NotificationContext';
import { Bell, X, CheckCheck, Trash2, BellOff } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

function notificationTitle(title = '') {
  // Older system notifications were saved with decorative prefixes.
  return title
    .replace(/^(?:[✅❌📋⚠🚪📤⏰🏠📍🔔💸💳💰🤖📅🍽📬🚨📢🔄🛏]\uFE0F?\s*)+/u, '')
    .replace(/^(Leave Request|Late Exit|Late Return|New Complaint|Monthly Bill|Outing Request|Incoming|Late Outing Return|Room Change Request|Room Application) \u2014 /i, '$1: ')
    .replace(/^Leave Approved \u2014 Pass QR Ready$/i, 'Leave approved. QR pass ready.')
    .replace(/^Return Recorded \u2014 On Time$/i, 'On-time return recorded')
    .replace(/^AI: Frequent Absence Detected$/i, 'Frequent absences');
}

const TYPE_COLOR = {
  leave_approved: 'bg-green-50 border-green-200',
  leave_rejected: 'bg-red-50 border-red-200',
  leave_late_return: 'bg-orange-50 border-orange-200',
  outing_overdue: 'bg-orange-50 border-orange-200',
  ai_flag: 'bg-slate-50 border-slate-200',
  fine_imposed: 'bg-red-50 border-red-200',
  complaint_raised: 'bg-yellow-50 border-yellow-200',
};

export default function NotificationPanel() {
  const navigate = useNavigate();
  const { notifications, unreadCount, panelOpen, loading, closePanel, markRead, markAll, deleteOne } = useNotifications();

  const handleClick = async (notif) => {
    if (!notif.read) await markRead(notif._id);
    if (notif.link) { navigate(notif.link); closePanel(); }
  };

  if (!panelOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/20" onClick={closePanel} />

      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-full sm:w-96 bg-white shadow-2xl z-50 flex flex-col animate-slide-in border-l border-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0 bg-gradient-to-r from-slate-50 to-teal-50">
          <div className="flex items-center gap-2.5">
            <Bell size={18} className="text-primary-600" />
            <h2 className="font-semibold text-gray-800">Notifications</h2>
            {unreadCount > 0 && (
              <span className="bg-rose-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">{unreadCount}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button onClick={markAll} className="text-xs text-primary-600 hover:text-primary-800 flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-100 transition-colors">
                <CheckCheck size={13} /> Mark all read
              </button>
            )}
            <button onClick={closePanel} className="w-8 h-8 rounded-xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 transition-colors">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {loading && (
            <div className="flex justify-center py-10">
              <div className="w-6 h-6 rounded-full border-3 border-slate-200 border-t-primary-600 animate-spin" />
            </div>
          )}

          {!loading && notifications.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-center px-6">
              <BellOff size={36} className="text-gray-300 mb-3" />
              <p className="text-sm font-medium text-gray-500">No notifications</p>
            </div>
          )}

          <div className="divide-y divide-gray-50">
            {notifications.map(n => (
              <div key={n._id}
                className={`flex gap-3 p-4 cursor-pointer hover:bg-gray-50 transition-colors border-l-4 ${!n.read ? 'bg-slate-50/40 border-l-primary-400' : 'border-l-transparent'} ${TYPE_COLOR[n.type] || ''}`}
                onClick={() => handleClick(n)}>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm ${!n.read ? 'font-semibold text-gray-900' : 'font-medium text-gray-700'}`}>{notificationTitle(n.title)}</p>
                  <p className="text-xs text-gray-500 mt-0.5 leading-relaxed line-clamp-2">{n.body?.replace(' \u2014 immediate attention required.', ' requires immediate attention.')}</p>
                  <p className="text-xs text-gray-400 mt-1">{formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}</p>
                </div>
                <button onClick={e => { e.stopPropagation(); deleteOne(n._id); }} className="flex-shrink-0 text-gray-300 hover:text-red-400 transition-colors mt-0.5 w-6 h-6 flex items-center justify-center rounded hover:bg-red-50">
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
