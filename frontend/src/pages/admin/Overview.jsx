import { ArrowRight, BookOpen, Building2, CircleCheckBig, IndianRupee, Percent, UserPlus, Users, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RankChart, TrendChart } from '@/components/Charts';
import { Rosette } from '@/components/layout/Ornaments';
import SourceExport from '@/components/table/SourceExport';
import { Card, Empty, Loaded, PageHeader, Stat, StatStrip, TextLink } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { compactMoney, money, monthLabel, number } from '@/lib/format';
import { useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, STATUS } from '@/lib/labels';

/** Work that waits for staff, only what this person may open. */
function Waiting({ items }) {
  return (
    <Card title="Waiting for you" className="h-full">
      {items.length ? <ul className="-my-3 divide-y divide-line">{items.map(({ icon: Icon, to, title, text }) => (
        <li key={to}><Link to={to} className="group flex items-center gap-3 py-3">
          <Icon className="size-5 shrink-0 text-primary" aria-hidden /><span className="min-w-0 flex-1"><span className="block font-semibold group-hover:underline">{title}</span><span className="block text-sm text-muted">{text}</span></span><ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link></li>))}</ul>
        : <p className="flex items-center gap-3 text-muted"><CircleCheckBig className="size-5 shrink-0 text-good" aria-hidden />Nothing is waiting. New applications, unpaid orders and new leads appear here.</p>}
    </Card>
  );
}
const TRENDS = [['certificates', 'Certificates', 'Certificates issued per month over the last 12 months'], ['revenue', 'Revenue', 'Revenue per month over the last 12 months', compactMoney]];
function Trends({ data }) {
  const [at, setAt] = useState(0);
  const [key, name, label, format] = TRENDS[at];
  return (
    <Card title="The last 12 months" className="lg:col-span-2" action={<div role="group" aria-label="Measure" className="flex rounded-lg border border-line p-0.5">{TRENDS.map(([k, n], i) => <button key={k} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className={`min-h-9 rounded-md px-3 text-sm font-semibold ${i === at ? 'bg-primary text-on-primary' : 'text-muted hover:text-text'}`}>{n}</button>)}</div>}>
      <TrendChart data={data} dataKey={key} name={name} format={format} label={label} />
    </Card>
  );
}
const plural = (n, one, many) => `${number(n)} ${n === 1 ? one : many}`;
export default function Overview() {
  const { can } = useAuth();
  const query = useApi('/admin/dashboard');
  useTitle('Overview');
  return (
    <><PageHeader title="Overview" text={new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}><SourceExport source="dashboard-admin" name="Overview" /></PageHeader>
      <Loaded query={query}>{({ totals: t, series, certificatesByType, leadsByStatus }) => {
        const data = series.map((s) => ({ ...s, label: monthLabel(s.month) }));
        const leadsAt = (k) => leadsByStatus.find((x) => x._id === k)?.value ?? 0;
        const byStatus = Object.keys(STATUS.lead).map((k) => ({ label: STATUS.lead[k].label, value: leadsAt(k) })).filter((x) => x.value);
        const byType = Object.keys(CERT_TYPE).map((k) => ({ label: CERT_TYPE[k], value: certificatesByType.find((x) => x._id === k)?.value ?? 0 }));
        const waiting = [
          t.pendingPartners > 0 && can('partners.view') && { icon: Building2, to: '/admin/partners?status=pending', title: plural(t.pendingPartners, 'partner application', 'partner applications'), text: 'Check the documents and decide' },
          t.pendingPayments > 0 && can('payments.view') && { icon: Wallet, to: '/admin/payments', title: plural(t.pendingPayments, 'unpaid order', 'unpaid orders'), text: `${money(t.pendingAmount)} open` },
          leadsAt('new') > 0 && can('leads.view') && { icon: UserPlus, to: '/admin/leads', title: plural(leadsAt('new'), 'new lead', 'new leads'), text: 'Not contacted yet' },
        ].filter(Boolean);
        return (
          <>
            <div className="mb-6 grid gap-6 lg:grid-cols-3">
              <section className="look-seal flex min-h-60 flex-col justify-between gap-8 p-6 sm:p-8 lg:col-span-2">
                <Rosette />
                <h2 className="text-lg font-semibold">Certificates issued</h2>
                <div><p className="look-seal-value">{number(t.certificates)}</p><p className="look-seal-soft mt-3">{number(t.certificatesThisMonth)} this month</p></div>
                {can('certificates.view') && <Link to="/admin/certificates" className="inline-flex w-fit items-center gap-2 font-semibold hover:underline">All certificates<ArrowRight className="size-4" aria-hidden /></Link>}
              </section>
              <Waiting items={waiting} />
            </div>
            <StatStrip>
              <Stat icon={Users} label="Students" value={number(t.students)} to="/admin/students" /><Stat icon={Building2} label="Active partners" value={number(t.partners)} to="/admin/partners" />
              <Stat icon={BookOpen} label="Active courses" value={number(t.courses)} to="/admin/courses" /><Stat icon={IndianRupee} label="Revenue" value={money(t.revenue)} note="After refunds" to="/admin/payments" />
            </StatStrip>
            <div className="grid gap-6 lg:grid-cols-3">
              <Trends data={data} />
              <Card title="By type">{t.certificates ? <RankChart data={byType} name="Certificates" label="Certificates by type" /> : <Empty title="No certificates yet" />}</Card>
              <Card title="Leads by status" className="lg:col-span-2" action={<TextLink to="/admin/leads">Open CRM</TextLink>}>{byStatus.length ? <RankChart data={byStatus} name="Leads" label="Leads by status" /> : <Empty title="No leads yet" />}</Card>
              <Card icon={Percent} title="Lead conversion"><p className="look-seal-value">{t.conversionRate}%</p><p className="mt-3 text-muted">of {plural(t.leads, 'lead', 'leads')} became a customer</p><p className="mt-5"><TextLink to="/admin/reports?report=leads">Open the leads report</TextLink></p></Card>
            </div>
          </>
        );
      }}</Loaded></>
  );
}
