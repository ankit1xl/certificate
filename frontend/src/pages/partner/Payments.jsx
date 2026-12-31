// featureos:table-standard-format1@1.8.2
import { CreditCard, Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import DataTable from '@/components/table/DataTable';
import { PageHeader, Two } from '@/components/ui';
import { useTitle } from '@/lib/hooks';
import { options, PAY_METHOD, PURPOSE, STATUS } from '@/lib/labels';

const due = (p) => ['pending', 'initiated', 'failed'].includes(p.status);
export default function Payments() {
  const navigate = useNavigate();
  const open = (p) => navigate(`/partner/payments/${p._id}`);
  useTitle('Payments');
  return <><PageHeader title="Payments" /><DataTable source="partner-payments" name="Payments" url="/partners/payments" empty={{ title: 'No payments yet', text: 'An order is created each time you confirm an upload.' }}
    quickFilters={[{ name: 'status', label: 'Status', link: true, options: options(STATUS.payment) }, { name: 'from', label: 'From', type: 'date', link: true }, { name: 'to', label: 'To', type: 'date', link: true }]}
    columns={[
      { key: 'orderRef', label: 'Order', locked: true, pinned: true, fill: true, cell: (p) => <Two a={p.orderRef} b={p.upload?.originalName ?? PURPOSE[p.purpose]} to={`/partner/payments/${p._id}`} /> }, { key: 'purpose', label: 'For', options: options(PURPOSE), hidden: true }, { key: 'uploadName', label: 'Upload', value: (p) => p.upload?.originalName, hidden: true }, { key: 'createdAt', label: 'Date', type: 'date' },
      { key: 'amount', label: 'Amount', type: 'money' }, { key: 'refundedAmount', label: 'Refunded', type: 'money', value: (p) => p.refundedAmount || null }, { key: 'method', label: 'Method', options: options(PAY_METHOD), cell: (p) => (p.paidAt ? PAY_METHOD[p.method] : null) }, { key: 'paidAt', label: 'Paid on', type: 'datetime', hidden: true }, { key: 'gatewayPaymentId', label: 'Payment ID', hidden: true }, { key: 'status', label: 'Status', status: STATUS.payment },
    ]}
    rowActions={[{ key: 'pay', label: 'Go to payment', icon: CreditCard, show: due, onSelect: open }, { key: 'view', label: 'View payment', icon: Eye, show: (p) => !due(p), onSelect: open }]} /></>;
}
