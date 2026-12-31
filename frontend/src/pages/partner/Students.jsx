// featureos:table-standard-format1@1.8.2
import DataTable from '@/components/table/DataTable';
import { Badge, Button, PageHeader, Two } from '@/components/ui';
import { useTitle } from '@/lib/hooks';
import { CERT_TYPE, options, STATUS } from '@/lib/labels';

export default function Students() {
  useTitle('Students');
  return <><PageHeader title="Students" /><DataTable source="partner-students" name="Students" url="/partners/students" empty={{ title: 'No students yet', text: 'Students appear here after you import a file.', action: <Button to="/partner/upload">Upload students</Button> }}
    columns={[
      { key: 'student', label: 'Student', locked: true, pinned: true, fill: true, value: (e) => e.student?.name, cell: (e) => <Two a={e.student?.name ?? 'Deleted student'} b={e.student?.email} /> }, { key: 'email', label: 'Email', hidden: true, value: (e) => e.student?.email }, { key: 'phone', label: 'Phone', hidden: true, value: (e) => e.student?.phone }, { key: 'course', label: 'Course', value: (e) => e.course?.title },
      { key: 'certificateTypes', label: 'Certificates', options: options(CERT_TYPE), value: (e) => e.entitlements.map((x) => x.certificateType), cell: (e) => <span className="inline-flex flex-wrap gap-1">{e.entitlements.map((x) => <Badge key={x.certificateType}>{CERT_TYPE[x.certificateType]}</Badge>)}</span> },
      { key: 'progressPercent', label: 'Progress', type: 'percent' }, { key: 'attendancePercent', label: 'Attendance', type: 'percent' }, { key: 'createdAt', label: 'Added', type: 'date' }, { key: 'status', label: 'Status', status: STATUS.enrollment },
    ]} /></>;
}
