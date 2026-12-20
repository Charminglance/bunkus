import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BedDouble, Brain, CalendarCheck, DoorOpen, MessageSquareWarning, PlaneTakeoff, Wallet } from 'lucide-react';
import { format } from 'date-fns';
import { useAuth } from '../../context/AuthContext';
import AnimatedMetric from '../effects/AnimatedMetric';

const REVIEW_ITEMS = [
  { key: 'pendingLeaves', label: 'Pending leave', to: '/leave', icon: PlaneTakeoff, roles: ['warden', 'college_admin'] },
  { key: 'openComplaints', label: 'Open complaints', to: '/complaints', icon: MessageSquareWarning, roles: ['warden', 'college_admin', 'mess_admin', 'staff'] },
  { key: 'unpaidInvoices', label: 'Unpaid invoices', to: '/fees', icon: Wallet, roles: ['warden', 'college_admin'] },
  { key: 'openFlags', label: 'Review flags', to: '/ai-flags', icon: Brain, roles: ['warden', 'college_admin'] },
];

function ResidencePanel({ stats, showRooms }) {
  const allocated = stats.activeAllocations ?? 0;
  const students = stats.totalStudents ?? 0;
  const percent = students > 0 ? Math.min(100, Math.round(allocated / students * 100)) : 0;
  return (
    <section className="residence-panel animate-slide-in" aria-labelledby="residence-heading">
      <div className="relative z-10 flex items-center justify-between gap-3">
        <h2 id="residence-heading" className="flex items-center gap-2 text-sm font-semibold text-indigo-100">
          <BedDouble size={18} aria-hidden="true" /> Residence
        </h2>
        {showRooms && <Link to="/rooms" className="residence-link">View rooms <ArrowRight size={15} aria-hidden="true" /></Link>}
      </div>
      <div className="relative z-10 my-5">
        <p className="text-5xl font-semibold leading-none tracking-tight tabular-nums sm:text-6xl"><AnimatedMetric value={stats.availableRooms ?? 0} /></p>
        <p className="mt-1.5 text-sm font-medium text-blue-100">Rooms available</p>
      </div>
      <div className="relative z-10">
        <div className="flex justify-between gap-2 text-xs font-medium text-indigo-100">
          <span>{allocated} of {students} students allocated</span>
          <span>{stats.fullRooms ?? 0} full</span>
        </div>
        <div className="residence-track" aria-hidden="true">
          <div className="residence-fill" style={{ width: `${percent}%` }} />
        </div>
      </div>
    </section>
  );
}

function AttendancePanel({ present, absent, showAttendance }) {
  const marked = present + absent;
  const percentage = marked ? Math.round(present / marked * 100) : 0;
  return (
    <section className="card operation-panel" aria-labelledby="attendance-overview-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="attendance-overview-heading" className="flex items-center gap-2 font-semibold text-slate-900">
          <CalendarCheck size={18} aria-hidden="true" className="text-blue-700" /> Attendance today
        </h2>
        {showAttendance && <Link to="/attendance" className="operation-link">Open attendance <ArrowRight size={15} aria-hidden="true" /></Link>}
      </div>
      <div className="mt-4 flex flex-1 items-center gap-5">
        <div className="attendance-ring" style={{ '--attendance-angle': `${percentage * 3.6}deg` }} data-marked={marked > 0}>
          <span className="text-xl font-bold tabular-nums text-slate-950">{marked ? `${percentage}%` : '0'}</span>
          <span className="text-[11px] font-medium text-slate-600">{marked ? 'present' : 'marked'}</span>
        </div>
        <div className="min-w-0 flex-1">
          <dl className="divide-y divide-slate-100 text-sm text-slate-600">
            <div className="flex justify-between gap-2 py-2"><dt>Present</dt><dd className="font-semibold tabular-nums text-slate-900">{present}</dd></div>
            <div className="flex justify-between gap-2 py-2"><dt>Absent</dt><dd className="font-semibold tabular-nums text-slate-900">{absent}</dd></div>
          </dl>
          {!marked && <p className="mt-1 text-xs text-slate-600">No present or absent marks yet.</p>}
        </div>
      </div>
    </section>
  );
}

function activityRows(recentLogs, pendingLeaveList, recentComplaints, isRole) {
  const rows = [
    ...recentLogs.map(log => ({
      key: `gate-${log._id}`, title: log.student_id?.user_id?.name || 'Student',
      detail: `${log.direction === 'in' ? 'Entered' : 'Exited'} · ${log.location || 'Main gate'}`,
      time: log.timestamp, to: isRole('warden', 'college_admin', 'security_guard') ? '/attendance' : undefined, icon: DoorOpen,
    })),
    ...pendingLeaveList.map(leave => ({
      key: `leave-${leave._id}`, title: leave.student_id?.user_id?.name || 'Student', detail: 'Leave request',
      time: leave.createdAt || leave.start_datetime, to: isRole('warden', 'college_admin', 'security_guard') ? '/leave' : undefined, icon: PlaneTakeoff,
    })),
    ...recentComplaints.map(complaint => ({
      key: `complaint-${complaint._id}`, title: complaint.title, detail: 'Complaint',
      time: complaint.createdAt, to: isRole('warden', 'college_admin', 'mess_admin', 'staff') ? '/complaints' : undefined, icon: MessageSquareWarning,
    })),
  ];
  return rows.sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0)).slice(0, 6);
}

function ReviewPanel({ stats, items }) {
  const pending = items.reduce((count, item) => count + (stats[item.key] ?? 0), 0);
  return (
    <section className="card operation-panel" aria-labelledby="review-queue-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="review-queue-heading" className="font-semibold text-slate-900">Review queue</h2>
        <span className={pending ? 'badge-yellow' : 'badge-green'}>{pending ? `${pending} to review` : 'All clear'}</span>
      </div>
      <div className="mt-3 divide-y divide-slate-100">
        {items.map(({ key, label, to, icon: Icon }) => (
          <Link key={key} to={to} className="operation-row">
            <Icon size={17} className="shrink-0 text-indigo-700" aria-hidden="true" />
            <span className="flex-1 text-sm font-medium">{label}</span>
            <span className="text-sm font-semibold tabular-nums">{stats[key] ?? 0}</span>
            <ArrowRight size={15} className="operation-arrow text-slate-500" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}

function ActivityPanel({ rows, visitorCount, showVisitors, showGate }) {
  return (
    <section className="card operation-panel" aria-labelledby="activity-heading">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id="activity-heading" className="font-semibold text-slate-900">Recent activity</h2>
        {showVisitors
          ? <Link to="/visitors" className="operation-link">{visitorCount} visitors today <ArrowRight size={15} aria-hidden="true" /></Link>
          : <p className="text-xs text-slate-600">{visitorCount} visitors today</p>}
      </div>
      {rows.length === 0 ? (
        <div className="mt-4 flex items-start gap-3 rounded-xl bg-blue-50/70 p-4">
          <DoorOpen size={19} aria-hidden="true" className="shrink-0 text-blue-800" />
          <div>
            <p className="text-sm font-semibold text-slate-800">No recent activity</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">Gate movements, leave requests and complaints appear here.</p>
            {showGate && <Link to="/qr-scanner" className="operation-link mt-3">Open gate tools <ArrowRight size={15} aria-hidden="true" /></Link>}
          </div>
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {rows.map(({ key, title, detail, time, to, icon: Icon }) => {
            const Row = to ? Link : 'div';
            return (
              <li key={key}>
                <Row to={to} className="operation-row">
                  <Icon size={16} aria-hidden="true" className="shrink-0 text-blue-700" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{title}</p>
                    <p className="text-xs text-slate-600">{detail}</p>
                  </div>
                  {time && Number.isFinite(Date.parse(time)) && <time dateTime={time} className="shrink-0 text-xs text-slate-500">{format(new Date(time), 'dd MMM, HH:mm')}</time>}
                </Row>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function StaffOverview({ stats, recentLogs, pendingLeaveList, recentComplaints }) {
  const { isRole } = useAuth();
  const showGate = isRole('warden', 'college_admin', 'security_guard');
  const queue = REVIEW_ITEMS.filter(item => isRole(...item.roles));
  const rows = activityRows(recentLogs, pendingLeaveList, recentComplaints, isRole);

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <ResidencePanel stats={stats} showRooms={isRole('warden', 'college_admin')} />
        <AttendancePanel present={stats.todayPresent ?? 0} absent={stats.todayAbsent ?? 0} showAttendance={showGate} />
      </div>
      <div className={`grid gap-4 ${queue.length > 0 ? 'lg:grid-cols-[1fr_1.15fr]' : ''}`}>
        {queue.length > 0 && <ReviewPanel stats={stats} items={queue} />}
        <ActivityPanel rows={rows} visitorCount={stats.todayVisitors ?? 0} showVisitors={showGate} showGate={showGate} />
      </div>
    </>
  );
}
