import React, { useState, useEffect } from 'react';
import { reportAPI } from '../api';
import { downloadFile } from '../api';
import { PageHeader, Spinner, StatCard } from '../components/common/UI';
import { BarChart3, BedDouble, Wallet, CalendarCheck, PlaneTakeoff, MessageSquareWarning, Users, Download } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Legend } from 'recharts';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

const COLORS = ['#a21caf','#e11d48','#0ea5e9','#f59e0b','#22c55e','#8b5cf6','#ec4899'];

export default function Reports() {
  const [occupancy,  setOccupancy]  = useState(null);
  const [dept,       setDept]       = useState([]);
  const [complaints, setComplaints] = useState(null);
  const [feeData,    setFeeData]    = useState(null);
  const [attData,    setAttData]    = useState(null);
  const [leaveData,  setLeaveData]  = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [startDate,  setStartDate]  = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]);
  const [endDate,    setEndDate]    = useState(new Date().toISOString().split('T')[0]);

  const fetchAll = () => {
    setLoading(true);
    Promise.all([
      reportAPI.roomOccupancy(),
      reportAPI.studentsByDept(),
      reportAPI.complaints(),
      reportAPI.feeCollection({ start_date: startDate, end_date: endDate }),
      reportAPI.attendance({ date: new Date().toISOString().split('T')[0] }),
      reportAPI.leaves({ start_date: startDate }),
    ]).then(([occ, d, comp, fee, att, lv]) => {
      setOccupancy(occ.data.data);
      setDept(d.data.data);
      setComplaints(comp.data.data);
      setFeeData(fee.data.data);
      setAttData(att.data.data);
      setLeaveData(lv.data.data);
    }).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => { fetchAll(); }, [startDate, endDate]);

  const exportStudents  = () => downloadFile(`/api/students/export`, 'students.xlsx');
  const exportAttendance = () => downloadFile(`/api/attendance/export?start_date=${startDate}&end_date=${endDate}`, `attendance_${startDate}_${endDate}.xlsx`);
  const exportInvoices  = () => downloadFile(`/api/fees/invoices/export`, 'invoices.xlsx');
  const exportVisitors  = () => downloadFile(`/api/visitors/export`, 'visitors.xlsx');

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;

  // Fee data
  const feeTxns = feeData?.txns || [];
  const feeInv  = feeData?.invoices || [];
  const totalCollected = feeTxns.reduce((a,t)=>a+t.total,0);
  const totalUnpaid    = feeInv.find(i=>i._id==='unpaid')?.total || 0;

  // Attendance today
  const presentToday = attData?.find(a=>a._id==='present')?.count || 0;
  const absentToday  = attData?.find(a=>a._id==='absent')?.count  || 0;

  // Leave summary
  const leaveSummary = leaveData?.summary || {};
  const leaveList    = leaveData?.leaves  || [];

  const leavePie = [
    { name:'Approved', value: leaveSummary.approved||0 },
    { name:'Pending',  value: leaveSummary.pending||0 },
    { name:'Rejected', value: leaveSummary.rejected||0 },
    { name:'Late Returns', value: leaveSummary.lateReturns||0 },
  ].filter(x=>x.value>0);

  const feeMethodData = feeTxns.map(t => ({ method: t._id?.replace('_',' '), amount: t.total, count: t.count }));

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader title="Reports & Analytics" subtitle="All modules — exportable" />

      {/* Date range filter */}
      <div className="card flex flex-wrap gap-3 items-end">
        <div><label className="label">From</label><input type="date" className="input" value={startDate} onChange={e=>setStartDate(e.target.value)}/></div>
        <div><label className="label">To</label><input type="date" className="input" value={endDate} onChange={e=>setEndDate(e.target.value)}/></div>
        <button onClick={fetchAll} className="btn-secondary">Refresh</button>
        <div className="flex gap-2 flex-wrap ml-auto">
          <button onClick={exportStudents}  className="btn-secondary text-xs"><Download size={13}/> Students</button>
          <button onClick={exportAttendance} className="btn-secondary text-xs"><Download size={13}/> Attendance</button>
          <button onClick={exportInvoices}  className="btn-secondary text-xs"><Download size={13}/> Invoices</button>
          <button onClick={exportVisitors}  className="btn-secondary text-xs"><Download size={13}/> Visitors</button>
        </div>
      </div>

      {/* Top stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Room Occupancy" value={`${occupancy?.summary?.occupancyRate||0}%`} icon={BedDouble} color="purple" sub={`${occupancy?.summary?.occupied||0} / ${occupancy?.summary?.total||0} beds`}/>
        <StatCard label="Fees Collected" value={`₹${(totalCollected/1000).toFixed(0)}k`} icon={Wallet} color="green" sub={`${startDate} to ${endDate}`}/>
        <StatCard label="Today Present" value={presentToday} icon={CalendarCheck} color="blue" sub={`${absentToday} absent`}/>
        <StatCard label="Leaves (Period)" value={leaveSummary.total||0} icon={PlaneTakeoff} color="orange" sub={`${leaveSummary.lateReturns||0} late returns`}/>
      </div>

      {/* Charts row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Students by dept */}
        <div className="card">
          <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2"><Users size={15} className="text-primary-500"/> Students by Department</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={dept} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#f3e8ff"/>
              <XAxis type="number" tick={{ fontSize:11 }}/>
              <YAxis dataKey="_id" type="category" tick={{ fontSize:10 }} width={130}/>
              <Tooltip/>
              <Bar dataKey="count" fill="#a21caf" radius={[0,4,4,0]}/>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Fee collection by method */}
        <div className="card">
          <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2"><Wallet size={15} className="text-green-500"/> Fee Collection by Method</h3>
          {feeMethodData.length===0?<p className="text-gray-400 text-center py-10 text-sm">No fee data for period</p>:(
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={feeMethodData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3e8ff"/>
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
          {leavePie.length===0?<p className="text-gray-400 text-center py-8 text-sm">No leaves in period</p>:(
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
                <CartesianGrid strokeDasharray="3 3" stroke="#f3e8ff"/>
                <XAxis dataKey="category" tick={{ fontSize:10 }}/>
                <YAxis tick={{ fontSize:11 }}/>
                <Tooltip/>
                <Legend/>
                <Bar dataKey="count" name="Total" fill="#a21caf" radius={[3,3,0,0]}/>
                <Bar dataKey="urgent" name="Urgent" fill="#e11d48" radius={[3,3,0,0]}/>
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
