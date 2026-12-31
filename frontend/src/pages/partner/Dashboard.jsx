// featureos:table-standard-format1@1.8.2
import { Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import DataTable from '@/components/table/DataTable';
import SourceExport from '@/components/table/SourceExport';
import { Button, Loaded, PageHeader, Stat, StatStrip, TextLink, Two } from '@/components/ui';
import { date, money, number } from '@/lib/format';
import { useApi, useTitle } from '@/lib/hooks';
import { PURPOSE, STATUS } from '@/lib/labels';

export default function Dashboard() {
  const query = useApi('/partners/dashboard');
  const navigate = useNavigate();
  useTitle('Dashboard');
  return (
    <><PageHeader title="Dashboard"><SourceExport source="dashboard-partner" name="Dashboard" /><Button to="/partner/upload">Upload students</Button></PageHeader>
      <Loaded query={query}>{({ totals: t, registrationFee: fee }) => (
        <>
          {fee && <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-warn-soft p-4"><p><span className="font-semibold text-warn">Registration fee due: {money(fee.amount)}.</span> You can import students after it is paid.</p><Button size="sm" to={`/partner/payments/${fee._id}`}>Pay now</Button></div>}
          <StatStrip className="grid-cols-2 lg:grid-cols-5 [&>*:last-child]:max-lg:col-span-2">
            <Stat label="Uploaded students" value={number(t.students)} to="/partner/students" /><Stat label="Registered students" value={number(t.registered)} to="/partner/students" />
            <Stat label="Pending payments" value={number(t.pendingPayments.count)} note={money(t.pendingPayments.amount)} to="/partner/payments" /><Stat label="Completed payments" value={number(t.completedPayments.count)} note={money(t.completedPayments.amount)} to="/partner/payments?status=successful" /><Stat label="Certificates" value={number(t.certificates)} to="/partner/certificates" />
          </StatStrip>
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <DataTable title="Recent transactions" name="Recent transactions" paramPrefix="pay" defaultLimit={10} titleAction={<TextLink to="/partner/payments">All payments</TextLink>} source="partner-payments" url="/partners/payments" empty={{ title: 'No payments yet' }} columns={[
              { key: 'orderRef', label: 'Order', locked: true, fill: true, cell: (p) => <Two a={p.orderRef} b={PURPOSE[p.purpose]} to={`/partner/payments/${p._id}`} /> }, { key: 'createdAt', label: 'Date', type: 'date', hidden: true }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'status', label: 'Status', status: STATUS.payment },
            ]} rowActions={[{ key: 'view', label: 'View payment', icon: Eye, onSelect: (p) => navigate(`/partner/payments/${p._id}`) }]} />
            <DataTable title="Upload history" name="Upload history" paramPrefix="upl" defaultLimit={10} titleAction={<TextLink to="/partner/uploads">All uploads</TextLink>} source="partner-uploads" url="/partners/uploads" empty={{ title: 'No uploads yet', text: 'Upload a spreadsheet of students to get started.' }} columns={[
              { key: 'originalName', label: 'File', locked: true, fill: true, cell: (u) => <Two a={u.originalName} b={date(u.createdAt)} to={`/partner/uploads/${u._id}`} /> }, { key: 'createdAt', label: 'Uploaded', type: 'datetime', hidden: true }, { key: 'importedRows', label: 'Imported', type: 'number' }, { key: 'status', label: 'Status', status: STATUS.upload },
            ]} rowActions={[{ key: 'view', label: 'View upload', icon: Eye, onSelect: (u) => navigate(`/partner/uploads/${u._id}`) }]} />
          </div>
        </>
      )}</Loaded></>
  );
}
