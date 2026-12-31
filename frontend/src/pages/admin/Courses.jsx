// featureos:table-standard-format1@1.8.2
import { Eye, EyeOff, Pencil, Plus, Users } from 'lucide-react';
import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import DataTable from '@/components/table/DataTable';
import { Badge, Button, PageHeader, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useTitle } from '@/lib/hooks';
import { CERT_TYPE, LEVEL, options, STATUS } from '@/lib/labels';

const publish = (isPublished) => (c) => api.put(`/admin/courses/${c._id}`, { isPublished });
export default function Courses() {
  const table = useRef(null);
  const navigate = useNavigate();
  const { can } = useAuth();
  const manage = can('courses.manage');
  useTitle('Courses');
  return <><PageHeader title="Courses" text="Courses and the certificates each one offers.">{manage && <Button icon={Plus} to="/admin/courses/new">Add course</Button>}</PageHeader><DataTable ref={table} source="admin-courses" name="Courses" url="/admin/courses" empty={{ title: 'No courses yet', text: 'Add your first course, then set its price under Pricing & Fees.' }}
    quickFilters={[{ name: 'status', label: 'Status', link: true, options: options(STATUS.course) }]}
    columns={[
      { key: 'title', label: 'Course', locked: true, pinned: true, fill: true, cell: (c) => <Two a={c.title} b={c.code} to={`/admin/courses/${c._id}`} /> }, { key: 'code', label: 'Code', hidden: true }, { key: 'level', label: 'Level', options: options(LEVEL), hidden: true }, { key: 'durationHours', label: 'Duration (hours)', type: 'number', value: (c) => c.durationHours || null },
      { key: 'certificateTypes', label: 'Certificates', options: options(CERT_TYPE), cell: (c) => <span className="inline-flex flex-wrap gap-1">{c.certificateTypes.map((t) => <Badge key={t}>{CERT_TYPE[t]}</Badge>)}</span> },
      { key: 'partnerAccess', label: 'Partners', cell: (c) => (c.partnerAccess === 'all' ? 'All' : `${c.assignedPartners.length} assigned`) }, { key: 'status', label: 'Status', status: STATUS.course, value: (c) => (c.archivedAt ? 'archived' : c.isPublished ? 'published' : 'draft') },
      { key: 'createdAt', label: 'Added', type: 'date', hidden: true }, { key: 'updatedAt', label: 'Last changed', type: 'date', hidden: true },
    ]}
    rowActions={[{ key: 'open', label: manage ? 'Edit course' : 'View course', icon: manage ? Pencil : Eye, onSelect: (c) => navigate(`/admin/courses/${c._id}`) }, { key: 'students', label: 'Students and attendance', icon: Users, show: () => can('students.view'), onSelect: (c) => navigate(`/admin/courses/${c._id}?tab=students`) }]}
    bulkActions={manage ? [
      { key: 'on', label: 'Publish', icon: Eye, text: 'They appear on the website and partners can add students.', skip: (c) => (c.archivedAt ? 'archived' : c.isPublished && 'already published'), run: publish(true) },
      { key: 'off', label: 'Unpublish', icon: EyeOff, text: 'They disappear from the website and partners can no longer add students. Current students keep access.', skip: (c) => (c.archivedAt ? 'archived' : !c.isPublished && 'already a draft'), run: publish(false) },
    ] : []} /></>;
}
