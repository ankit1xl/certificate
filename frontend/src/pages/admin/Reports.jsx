// featureos:table-standard-format1@1.8.2
import { useSearchParams } from 'react-router-dom';
import DataTable from '@/components/table/DataTable';
import SourceExport from '@/components/table/SourceExport';
import { Card, ErrorState, Field, PageHeader } from '@/components/ui';
import { money, monthLabel, number } from '@/lib/format';
import { useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, STATUS } from '@/lib/labels';

const REPORTS = { 'certificates-by-type': 'Certificates by type', 'certificates-by-course': 'Certificates by course', enrollments: 'Student enrollment', partners: 'Partner performance', revenue: 'Revenue by month', payments: 'Payments by status', leads: 'Lead conversion', growth: 'Monthly growth' };
const TEXT = { type: (v) => CERT_TYPE[v], status: (v) => STATUS.payment[v]?.label, month: monthLabel };
const show = (c, v) => ({ money: () => money(v), number: () => number(v), percent: () => `${v}%` })[c.type]?.() ?? TEXT[c.key]?.(v) ?? v ?? '–';
export default function Reports() {
  const [params, setParams] = useSearchParams();
  const key = REPORTS[params.get('report')] ? params.get('report') : 'certificates-by-type';
  const range = { from: params.get('from') ?? '', to: params.get('to') ?? '' };
  const query = useApi(`/admin/reports/${key}`, range);
  useTitle('Reports');
  // A new report has other columns, so the table's own search, sort and filters start again.
  const open = (report) => setParams(Object.fromEntries(Object.entries({ report, ...range }).filter(([, v]) => v)), { replace: true });
  const set = (k, v) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  const { data } = query;
  const sum = (c) => data.rows.reduce((s, r) => s + r[c.key], 0);
  const sub = [range.from && `from ${range.from}`, range.to && `to ${range.to}`].filter(Boolean).join(' ');
  return (
    <><PageHeader title="Reports" text="Totals for the report and dates you choose." />
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <Field label="Report" as="select" className="min-w-56" options={Object.entries(REPORTS).map(([value, label]) => ({ value, label }))} value={key} onChange={(e) => open(e.target.value)} /><Field label="From" type="date" value={range.from} onChange={(e) => set('from', e.target.value)} /><Field label="To" type="date" value={range.to} onChange={(e) => set('to', e.target.value)} /></div>
      {query.error ? <Card><ErrorState error={query.error} retry={query.reload} /></Card> : (
        <DataTable key={key} name={REPORTS[key]} rows={data?.rows.map((r, i) => ({ ...r, key: i }))} busy={query.loading} rowKey={(r) => r.key} empty={{ title: 'Nothing in this period', text: 'Choose a wider date range.' }}
          actions={<SourceExport key={key} source={`report-${key}`} name={REPORTS[key]} sub={sub} itemsLabel="Columns" params={range} scopeLabel={sub ? sub[0].toUpperCase() + sub.slice(1) : 'All time'} />}
          columns={(data?.columns ?? []).map((c, i) => ({ key: c.key, label: c.label, type: ['money', 'number', 'percent'].includes(c.type) ? c.type : 'text', locked: i === 0, pinned: i === 0, fill: i === 0, ...(TEXT[c.key] && { options: [...new Set(data.rows.map((r) => r[c.key]))].map((v) => ({ value: v, label: show(c, v) })), type: 'enum' }), cell: (r) => show(c, r[c.key]) }))}
          footer={data?.rows.length > 1 ? (c) => (c.locked ? 'Total' : ['number', 'money'].includes(c.type) ? show(c, sum(c)) : null) : undefined} />
      )}</>
  );
}
