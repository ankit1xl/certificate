// featureos:table-standard-format1@1.8.2
import { Eye, UserCheck, UserX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useRef } from 'react';
import DataTable from '@/components/table/DataTable';
import { PageHeader, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useTitle } from '@/lib/hooks';
import { options, STATUS } from '@/lib/labels';

const set = (status) => (p) => api.post(`/admin/partners/${p._id}/status`, { status });
export default function Partners() {
  const table = useRef(null);
  const navigate = useNavigate();
  const { can } = useAuth();
  useTitle('Partners');
  return <><PageHeader title="Partners" text="Organizations that upload students, and new applications." /><DataTable ref={table} source="admin-partners" name="Partners" url="/admin/partners" empty={{ title: 'No partners yet', text: 'Applications from the website appear here for approval.' }}
    quickFilters={[{ name: 'status', label: 'Status', link: true, options: options(STATUS.partner) }, { name: 'from', label: 'Applied from', type: 'date', link: true }, { name: 'to', label: 'Applied to', type: 'date', link: true }]}
    columns={[
      { key: 'organizationName', label: 'Organization', locked: true, pinned: true, fill: true, cell: (p) => <Two a={p.organizationName} b={p.organizationType} to={`/admin/partners/${p._id}`} /> }, { key: 'organizationType', label: 'Type', hidden: true },
      { key: 'contactPerson', label: 'Contact', cell: (p) => <Two a={p.contactPerson} b={p.email} /> }, { key: 'email', label: 'Email', hidden: true }, { key: 'phone', label: 'Phone', hidden: true }, { key: 'address', label: 'Address', hidden: true }, { key: 'gstNumber', label: 'GST number', hidden: true },
      { key: 'createdAt', label: 'Applied', type: 'date' }, { key: 'approvedAt', label: 'Approved', type: 'date', hidden: true }, { key: 'status', label: 'Status', status: STATUS.partner }, { key: 'statusReason', label: 'Status reason', hidden: true },
    ]}
    rowActions={[{ key: 'view', label: 'View partner', icon: Eye, onSelect: (p) => navigate(`/admin/partners/${p._id}`) }]}
    bulkActions={can('partners.manage') ? [
      { key: 'on', label: 'Activate', icon: UserCheck, text: 'They can sign in and upload students again. New applications are approved one at a time on the partner\'s page.', skip: (p) => (p.status === 'active' ? 'already active' : p.status !== 'inactive' && 'not a deactivated partner'), run: set('active') },
      { key: 'off', label: 'Deactivate', icon: UserX, text: 'They are signed out and lose access until you activate them again. Their students keep access.', skip: (p) => p.status !== 'active' && 'not active', run: set('inactive') },
    ] : []} /></>;
}
