import React from 'react';
import { TrendingUp } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const AXIS = { fontSize: 11, fill: '#536078' };

export default function DashboardCharts({ feeTrend, present, absent }) {
  const fees = feeTrend.map(row => ({ month: MONTHS[(row._id?.month || 1) - 1], amount: row.total || 0 }));
  const attendance = [
    { name: 'Present', value: present ?? 0, color: '#14796a' },
    { name: 'Absent', value: absent ?? 0, color: '#b45309' },
  ];
  const recorded = attendance.reduce((total, item) => total + item.value, 0);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <section className="card min-w-0 xl:col-span-2" aria-labelledby="fee-chart-title">
        <h2 id="fee-chart-title" className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800">
          <TrendingUp size={16} aria-hidden="true" /> Fee collection over the last six months
        </h2>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={fees} accessibilityLayer>
            <defs>
              <linearGradient id="dashboard-fee-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#14796a" stopOpacity={0.28} />
                <stop offset="100%" stopColor="#14796a" stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#e0e5dd" />
            <XAxis dataKey="month" tick={AXIS} axisLine={false} tickLine={false} />
            <YAxis width={50} tickFormatter={value => `₹${(value / 1000).toFixed(0)}k`} tick={AXIS} axisLine={false} tickLine={false} />
            <Tooltip formatter={value => [`₹${value.toLocaleString('en-IN')}`, 'Collected']} />
            <Area type="monotone" dataKey="amount" stroke="#14796a" strokeWidth={2.5} fill="url(#dashboard-fee-fill)" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </section>
      <section className="card min-w-0" aria-labelledby="attendance-chart-title">
        <h2 id="attendance-chart-title" className="mb-4 text-sm font-semibold text-slate-800">Today's attendance</h2>
        {recorded > 0 ? (
          <div className="relative">
            <ResponsiveContainer width="100%" height={145}>
              <PieChart>
                <Pie data={attendance} innerRadius={42} outerRadius={62} paddingAngle={3} dataKey="value" isAnimationActive={false}>
                  {attendance.map(item => <Cell key={item.name} fill={item.color} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <p className="text-xl font-bold leading-none tabular-nums text-slate-900">{Math.round((attendance[0].value / recorded) * 100)}%</p>
              <p className="mt-1 text-xs text-slate-600">Present</p>
            </div>
          </div>
        ) : <p className="grid h-[145px] place-items-center text-sm text-slate-600">No attendance recorded today</p>}
        <dl className="mt-2 space-y-1.5 text-xs">
          {attendance.map(item => (
            <div key={item.name} className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-slate-600">
                <span aria-hidden="true" className="size-2 rounded-full" style={{ background: item.color }} />
                {item.name}
              </dt>
              <dd className="font-semibold tabular-nums text-slate-900">{item.value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
