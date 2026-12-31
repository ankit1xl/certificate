import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const axis = { stroke: 'var(--muted)', tick: { fill: 'var(--muted)', fontSize: 13 }, tickLine: false, axisLine: false };
const tip = { contentStyle: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--look-tip-radius, 6px)', color: 'var(--text)' }, labelStyle: { color: 'var(--muted)' }, itemStyle: { color: 'var(--text)' }, cursor: { fill: 'var(--sunken)', stroke: 'var(--line)' } };

/** One measure over time. The figures are also in the Reports tables for screen readers. */
export function TrendChart({ data, dataKey, name, format = String, label }) {
  return (
    <div role="img" aria-label={label} className="h-64"><ResponsiveContainer><AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="label" {...axis} minTickGap={24} /><YAxis {...axis} width={64} allowDecimals={false} tickFormatter={format} />
      <Tooltip {...tip} formatter={(v) => [format(v), name]} /><Area type="linear" dataKey={dataKey} stroke="var(--primary)" strokeWidth={2} fill="var(--primary-soft)" isAnimationActive={false} />
    </AreaChart></ResponsiveContainer></div>
  );
}
export function RankChart({ data, name, label }) {
  return (
    <div role="img" aria-label={label} style={{ height: Math.max(120, data.length * 40 + 30) }}><ResponsiveContainer><BarChart data={data} layout="vertical" margin={{ top: 0, right: 32, left: 0, bottom: 0 }}>
      <XAxis type="number" hide allowDecimals={false} /><YAxis type="category" dataKey="label" {...axis} width={112} /><Tooltip {...tip} formatter={(v) => [v, name]} /><Bar dataKey="value" fill="var(--primary)" barSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false} label={{ position: 'right', fill: 'var(--text)', fontSize: 13 }} />
    </BarChart></ResponsiveContainer></div>
  );
}
