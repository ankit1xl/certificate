import { RankChart, TrendChart } from '@/components/Charts';
import SourceExport from '@/components/table/SourceExport';
import { Card, Empty, Loaded, PageHeader, Stat, StatStrip, TextLink } from '@/components/ui';
import { compactMoney, money, monthLabel, number } from '@/lib/format';
import { useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, STATUS } from '@/lib/labels';

export default function Overview() {
  const query = useApi('/admin/dashboard');
  useTitle('Overview');
  return (
    <><PageHeader title="Overview"><SourceExport source="dashboard-admin" name="Overview" /></PageHeader>
      <Loaded query={query}>{({ totals: t, series, certificatesByType, leadsByStatus }) => {
        const data = series.map((s) => ({ ...s, label: monthLabel(s.month) }));
        const byStatus = Object.keys(STATUS.lead).map((k) => ({ label: STATUS.lead[k].label, value: leadsByStatus.find((x) => x._id === k)?.value ?? 0 })).filter((x) => x.value);
        const byType = Object.keys(CERT_TYPE).map((k) => ({ label: CERT_TYPE[k], value: certificatesByType.find((x) => x._id === k)?.value ?? 0 }));
        return (
          <>
            <StatStrip>
              <Stat label="Students" value={number(t.students)} to="/admin/students" /><Stat label="Active partners" value={number(t.partners)} note={t.pendingPartners ? `${t.pendingPartners} awaiting approval` : null} to={t.pendingPartners ? '/admin/partners?status=pending' : '/admin/partners'} />
              <Stat label="Active courses" value={number(t.courses)} to="/admin/courses" /><Stat label="Revenue (after refunds)" value={money(t.revenue)} to="/admin/payments" />
              <Stat label="Certificates" value={number(t.certificates)} note={`${number(t.certificatesThisMonth)} this month`} to="/admin/certificates" /><Stat label="Pending payments" value={number(t.pendingPayments)} note={money(t.pendingAmount)} to="/admin/payments" />
              <Stat label="Leads" value={number(t.leads)} to="/admin/leads" /><Stat label="Lead conversion" value={`${t.conversionRate}%`} to="/admin/reports?report=leads" />
            </StatStrip>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="Certificates per month"><TrendChart data={data} dataKey="certificates" name="Certificates" label="Certificates issued per month over the last 12 months" /></Card>
              <Card title="Revenue per month"><TrendChart data={data} dataKey="revenue" name="Revenue" format={compactMoney} label="Revenue per month over the last 12 months" /></Card>
              <Card title="Certificates by type">{t.certificates ? <RankChart data={byType} name="Certificates" label="Certificates by type" /> : <Empty title="No certificates yet" />}</Card>
              <Card title="Leads by status" action={<TextLink to="/admin/leads">Open CRM</TextLink>}>{byStatus.length ? <RankChart data={byStatus} name="Leads" label="Leads by status" /> : <Empty title="No leads yet" />}</Card>
            </div>
          </>
        );
      }}</Loaded></>
  );
}
