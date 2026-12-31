// featureos:table-standard-format1@1.8.2
import { Building2, Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import DataTable from '@/components/table/DataTable';
import { Badge, PageHeader, Status, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useApi, useTitle } from '@/lib/hooks';
import { options, PAY_METHOD, PURPOSE, STATUS } from '@/lib/labels';

export default function Payments() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const partners = useApi(can('partners.view') ? '/admin/partners' : null, { limit: 100 });
  useTitle('Payments');
  return <><PageHeader title="Payments" text="Partner orders, payments and refunds." /><DataTable source="admin-payments" name="Payments" url="/admin/payments" empty={{ title: 'No payments yet', text: 'Orders appear when partners confirm an upload.' }}
    quickFilters={[{ name: 'partner', label: 'Partner', link: true, options: (partners.data ?? []).map((p) => ({ value: p._id, label: p.organizationName })) }, { name: 'status', label: 'Status', link: true, options: options(STATUS.payment) }, { name: 'from', label: 'From', type: 'date', link: true }, { name: 'to', label: 'To', type: 'date', link: true }]}
    columns={[
      { key: 'orderRef', label: 'Order', locked: true, pinned: true, fill: true, cell: (p) => <Two a={p.orderRef} b={PURPOSE[p.purpose]} to={`/admin/payments/${p._id}`} /> }, { key: 'purpose', label: 'For', options: options(PURPOSE), hidden: true }, { key: 'partner', label: 'Partner', value: (p) => p.partner?.organizationName }, { key: 'uploadName', label: 'Upload', value: (p) => p.upload?.originalName, hidden: true },
      { key: 'createdAt', label: 'Date', type: 'date' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'refundedAmount', label: 'Refunded', type: 'money', value: (p) => p.refundedAmount || null }, { key: 'method', label: 'Method', options: options(PAY_METHOD), cell: (p) => (p.paidAt ? PAY_METHOD[p.method] : null) }, { key: 'paidAt', label: 'Paid on', type: 'datetime', hidden: true },
      { key: 'gatewayPaymentId', label: 'Payment ID', hidden: true }, { key: 'offlineReference', label: 'Offline reference', hidden: true }, { key: 'failureReason', label: 'Failure reason', hidden: true }, { key: 'needsReview', label: 'Needs review', hidden: true },
      { key: 'status', label: 'Status', status: STATUS.payment, cell: (p) => <span className="inline-flex flex-wrap gap-1"><Status of={STATUS.payment} value={p.status} />{p.needsReview && <Badge tone="bad">Needs review</Badge>}</span> },
    ]}
    rowActions={[{ key: 'view', label: 'View payment', icon: Eye, onSelect: (p) => navigate(`/admin/payments/${p._id}`) }, { key: 'partner', label: 'View partner', icon: Building2, show: (p) => can('partners.view') && p.partner, onSelect: (p) => navigate(`/admin/partners/${p.partner._id}`) }]} /></>;
}
