import React from 'react';
import { TrendingUp } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const AXIS = { fontSize: 11, fill: '#536078' };

export default function DashboardCharts({ feeTrend }) {
  const fees = feeTrend.map(row => ({ month: MONTHS[(row._id?.month || 1) - 1], amount: row.total || 0 }));
  return (
      <section className="card min-w-0" aria-labelledby="fee-chart-title">
        <h2 id="fee-chart-title" className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800">
          <TrendingUp size={16} aria-hidden="true" /> Fee collection over the last six months
        </h2>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={fees} accessibilityLayer>
            <defs>
              <linearGradient id="dashboard-fee-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4167bf" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#4167bf" stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#e0e5dd" />
            <XAxis dataKey="month" tick={AXIS} axisLine={false} tickLine={false} />
            <YAxis width={50} tickFormatter={value => `₹${(value / 1000).toFixed(0)}k`} tick={AXIS} axisLine={false} tickLine={false} />
            <Tooltip formatter={value => [`₹${value.toLocaleString('en-IN')}`, 'Collected']} />
            <Area type="monotone" dataKey="amount" stroke="#4167bf" strokeWidth={2.5} fill="url(#dashboard-fee-fill)" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </section>
  );
}
