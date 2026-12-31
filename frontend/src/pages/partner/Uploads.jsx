// featureos:table-standard-format1@1.8.2
import { CreditCard, Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import DataTable from '@/components/table/DataTable';
import { Button, PageHeader, Two } from '@/components/ui';
import { useTitle } from '@/lib/hooks';
import { STATUS } from '@/lib/labels';

export default function Uploads() {
  const navigate = useNavigate();
  useTitle('Upload history');
  return <><PageHeader title="Upload history"><Button to="/partner/upload">Upload students</Button></PageHeader><DataTable source="partner-uploads" name="Uploads" url="/partners/uploads" empty={{ title: 'No uploads yet', text: 'Every file you upload is listed here.' }} columns={[
    { key: 'originalName', label: 'File', locked: true, pinned: true, fill: true, cell: (u) => <Two a={u.originalName} to={`/partner/uploads/${u._id}`} /> }, { key: 'createdAt', label: 'Uploaded', type: 'datetime' }, { key: 'totalRows', label: 'Rows', type: 'number' }, { key: 'validRows', label: 'Rows ready', type: 'number', hidden: true }, { key: 'importedRows', label: 'Imported', type: 'number' }, { key: 'invalidRows', label: 'Problems', type: 'number' },
    { key: 'status', label: 'Upload', status: STATUS.upload }, { key: 'confirmedAt', label: 'Confirmed', type: 'datetime', hidden: true }, { key: 'order', label: 'Order', hidden: true, value: (u) => u.payment?.orderRef }, { key: 'amount', label: 'Amount', type: 'money', hidden: true, value: (u) => u.payment?.amount }, { key: 'payment', label: 'Payment', status: STATUS.payment, value: (u) => u.payment?.status },
  ]} rowActions={[{ key: 'view', label: 'View upload', icon: Eye, onSelect: (u) => navigate(`/partner/uploads/${u._id}`) }, { key: 'pay', label: 'View payment', icon: CreditCard, show: (u) => u.payment, onSelect: (u) => navigate(`/partner/payments/${u.payment._id}`) }]} /></>;
}
