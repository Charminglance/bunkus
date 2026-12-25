import React, { useState, useEffect } from 'react';
import { reportAPI } from '../api';
import { downloadFile } from '../api';
import { PageHeader, StatCard } from '../components/common/UI';
import { BarChart3, BedDouble, Wallet, CalendarCheck, PlaneTakeoff, MessageSquareWarning, Users, Download } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Legend } from 'recharts';
import { format } from 'date-fns';

const COLORS = ['#1d4ed8','#dc2626','#0ea5e9','#f59e0b','#22c55e','#0f766e','#0e7490'];

export default function Reports() {
  const [report, setReport] = useState({});
  const [refresh, setRefresh] = useState(0);
  const [startDate, setStartDate] = useState(() => format(new Date(), 'yyyy-MM-01'));
  const [endDate, setEndDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const validRange = Boolean(startDate && endDate && startDate <= endDate);

  useEffect(() => {
    if (!validRange) return;
    let active = true;
    setReport({});
    const period = { start_date: startDate, end_date: endDate };
    const requests = {
      occupancy: reportAPI.roomOccupancy(),
      department: reportAPI.studentsByDept(),
      complaints: reportAPI.complaints(),
      fees: reportAPI.feeCollection(period),
      attendance: reportAPI.attendance(period),
      leave: reportAPI.leaves(period),
    };
    for (const [key, request] of Object.entries(requests)) {
      request.then(({ data }) => {
        if (active) setReport(prev => ({ ...prev, [key]: { data: data.data } }));
      }).catch(() => {
        if (active) setReport(prev => ({ ...prev, [key]: { error: true } }));
      });
    }
    return () => { active = false; };
  }, [startDate, endDate, validRange, refresh]);

  const occupancy = report.occupancy?.data;
  const dept = report.department?.data || [];
  const complaints = report.complaints?.data;
  const feeData = report.fees?.data;
  const attData = report.attendance?.data;
  const leaveData = report.leave?.data;
  const availability = key => report[key]?.error ? 'Unavailable' : 'Loading…';

  const exportStudents = () => downloadFile('/api/students/export', 'students.xlsx');
  const exportAttendance = () => downloadFile(
    '/api/attendance/export?' + new URLSearchParams({ start_date: startDate, end_date: endDate }),
    'attendance_' + startDate + '_' + endDate + '.xlsx',
  );
  const exportInvoices = () => downloadFile('/api/fees/invoices/export', 'invoices.xlsx');
  const exportVisitors = () => downloadFile('/api/visitors/export', 'visitors.xlsx');

  // Fee data
  const feeTxns = feeData?.txns || [];
  const totalCollected = feeTxns.reduce((a,t)=>a+t.total,0);

  // Attendance today
  const presentCount = attData?.find(a=>a._id==='present')?.count || 0;
  const absentCount  = attData?.find(a=>a._id==='absent')?.count  || 0;

  // Leave summary
  const leaveSummary = leaveData?.summary || {};

  const leavePie = [
    { name:'Approved', value: leaveSummary.approved||0 },
    { name:'Pending',  value: leaveSummary.pending||0 },
    { name:'Rejected', value: leaveSummary.rejected||0 },
    { name:'Late Returns', value: leaveSummary.lateReturns||0 },
  ].filter(x=>x.value>0);

  const feeMethodData = feeTxns.map(t => ({ method: t._id?.replace('_',' '), amount: t.total, count: t.count }));

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader title="Reports" />

      {/* Date range filter */}
      <div className="card flex flex-wrap gap-3 items-end">
        <div><label className="label" htmlFor="report-from">From</label><input id="report-from" type="date" className="input" value={startDate} onChange={e=>setStartDate(e.target.value)}/></div>
        <div><label className="label" htmlFor="report-to">To</label><input id="report-to" type="date" className="input" value={endDate} onChange={e=>setEndDate(e.target.value)}/></div>
        <button disabled={!validRange} onClick={() => setRefresh(count => count + 1)} className="btn-secondary">Refresh</button>
        <div className="flex gap-2 flex-wrap ml-auto">
          <button onClick={exportStudents}  className="btn-secondary text-xs"><Download size={13}/> All students</button>
          <button disabled={!validRange} onClick={exportAttendance} className="btn-secondary text-xs"><Download size={13}/> Attendance</button>
          <button onClick={exportInvoices}  className="btn-secondary text-xs"><Download size={13}/> All invoices</button>
          <button onClick={exportVisitors}  className="btn-secondary text-xs"><Download size={13}/> All visitors</button>
        </div>
      </div>

      <p className="text-sm text-slate-600">The date range applies to historical totals and attendance export. Occupancy, departments and complaints are current snapshots.</p>
      {!validRange && <p role="alert" className="text-sm text-rose-700">Choose a valid date range.</p>}
      {Object.values(report).some(section => section.error) && <p role="status" className="text-sm text-rose-700">Some sections couldn’t load. Use Refresh to try again.</p>}

      {/* Top stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Room Occupancy" value={occupancy ? `${occupancy.summary.occupancyRate}%` : availability("occupancy")} icon={BedDouble} color="purple" sub={occupancy ? `${occupancy.summary.occupied} / ${occupancy.summary.total} beds` : undefined}/>
        <StatCard label="Fees Collected" value={feeData && validRange ? `₹${totalCollected.toLocaleString("en-IN")}` : availability("fees")} icon={Wallet} color="green" sub={`${startDate} to ${endDate}`}/>
        <StatCard label="Present marks" value={attData && validRange ? presentCount : availability("attendance")} icon={CalendarCheck} color="blue" sub={attData && validRange ? `${absentCount} absent marks` : undefined}/>
        <StatCard label="Leaves (Period)" value={leaveData && validRange ? leaveSummary.total : availability("leave")} icon={PlaneTakeoff} color="orange" sub={leaveData && validRange ? `${leaveSummary.lateReturns} late returns` : undefined}/>
      </div>

      {/* Charts row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Students by dept */}
        <div className="card">
          <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2"><Users size={15} className="text-primary-500"/> Students by Department</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={dept} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0"/>
              <XAxis type="number" tick={{ fontSize:11 }}/>
              <YAxis dataKey="_id" type="category" tick={{ fontSize:10 }} width={130}/>
              <Tooltip/>
              <Bar dataKey="count" fill="#1d4ed8" radius={[0,4,4,0]}/>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Fee collection by method */}
        <div className="card">
          <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2"><Wallet size={15} className="text-green-500"/> Fee Collection by Method</h3>
          {feeMethodData.length===0?<p className="text-slate-600 text-center py-10 text-sm">{feeData && validRange ? 'No fee data for this period' : availability('fees')}</p>:(
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={feeMethodData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0"/>
                <XAxis dataKey="method" tick={{ fontSize:11 }}/>
                <YAxis tickFormatter={v=>`₹${(v/1000).toFixed(0)}k`} tick={{ fontSize:11 }}/>
                <Tooltip formatter={v=>[`₹${v.toLocaleString('en-IN')}`, 'Amount']}/>
                <Bar dataKey="amount" fill="#22c55e" radius={[4,4,0,0]}/>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Charts row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Leave pie */}
        <div className="card">
          <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2"><PlaneTakeoff size={15} className="text-orange-500"/> Leave Breakdown</h3>
          {leavePie.length===0?<p className="text-gray-400 text-center py-8 text-sm">{leaveData && validRange ? 'No leaves in period' : availability('leave')}</p>:(
            <>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart><Pie data={leavePie} cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={3} dataKey="value">
                  {leavePie.map((_,i)=><Cell key={i} fill={COLORS[i]}/>)}
                </Pie><Tooltip/></PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 mt-2">
                {leavePie.map((item,i)=>(
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{background:COLORS[i]}}/><span className="text-gray-600">{item.name}</span></div>
                    <span className="font-bold">{item.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Complaint categories */}
        {complaints?.byCategory&&(
          <div className="card lg:col-span-2">
            <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2"><MessageSquareWarning size={15} className="text-rose-500"/> Complaints by Category</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={complaints.byCategory.map(c=>({ category:c._id, count:c.count, urgent:c.urgent }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0"/>
                <XAxis dataKey="category" tick={{ fontSize:10 }}/>
                <YAxis tick={{ fontSize:11 }}/>
                <Tooltip/>
                <Legend/>
                <Bar dataKey="count" name="Total" fill="#1d4ed8" radius={[3,3,0,0]}/>
                <Bar dataKey="urgent" name="Urgent" fill="#dc2626" radius={[3,3,0,0]}/>
              </BarChart>
            </ResponsiveContainer>
            {complaints.avgResolutionHours>0&&<p className="text-xs text-center text-gray-400 mt-2">Avg resolution time: <strong>{complaints.avgResolutionHours}h</strong></p>}
          </div>
        )}
      </div>

      {/* Room occupancy table */}
      {occupancy?.rooms&&(
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-700">Room Occupancy Detail</h3>
            <div className="flex gap-3 text-xs">
              <span className="badge badge-green">Occ: {occupancy.summary.occupied}</span>
              <span className="badge badge-gray">Vacant: {occupancy.summary.vacant}</span>
              <span className="badge badge-purple">{occupancy.summary.occupancyRate}%</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead><tr>{['Room','Hostel','Block','Floor','Type','Occupied','Status'].map(h=><th key={h} className="table-head">{h}</th>)}</tr></thead>
              <tbody>
                {occupancy.rooms.slice(0,20).map(r=>(
                  <tr key={r._id} className="border-t border-gray-100">
                    <td className="table-cell font-semibold">#{r.room_number}</td>
                    <td className="table-cell">{r.hostel_id?.name}</td>
                    <td className="table-cell">{r.block_id?.name}</td>
                    <td className="table-cell">Floor {r.floor_no}</td>
                    <td className="table-cell">{r.room_type_id?.name}</td>
                    <td className="table-cell">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-gray-100 rounded-full h-1.5 max-w-[60px]"><div className={`h-full rounded-full ${r.occupied>=r.capacity?'bg-red-500':r.occupied>0?'bg-yellow-500':'bg-green-500'}`} style={{width:`${(r.occupied/r.capacity)*100}%`}}/></div>
                        <span className="text-xs">{r.occupied}/{r.capacity}</span>
                      </div>
                    </td>
                    <td className="table-cell"><span className={`badge ${r.status==='available'?'badge-green':r.status==='full'?'badge-red':'badge-gray'}`}>{r.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
