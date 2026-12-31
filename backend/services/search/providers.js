// featureos:global-header@1.0.0
import Certificate from '../../models/Certificate.js';
import Course from '../../models/Course.js';
import Enrollment from '../../models/Enrollment.js';
import Exam from '../../models/Exam.js';
import ExamAttempt from '../../models/ExamAttempt.js';
import ExcelUpload from '../../models/ExcelUpload.js';
import Lead from '../../models/Lead.js';
import Partner from '../../models/Partner.js';
import Payment from '../../models/Payment.js';
import Student from '../../models/Student.js';
import { formatMoney } from '../../utils/money.js';

const registry = new Map();
/**
 * A module joins search by registering once.
 * - version: raise it when toDocument changes, and the module is indexed again on the next start
 * - indexable: the records that belong in search; anything else is removed from the index
 * - statuses: word -> tone, the same words and tones the module's own pages use
 * - links: the page a row opens, per audience. No link for an audience means that audience never sees the row
 * - dependents: rows elsewhere that repeat this record's title
 * - sweep: read every record nightly, because who may see a row depends on other collections
 */
export function registerSearchProvider(provider) {
  registry.set(provider.key, { version: 1, indexable: {}, statuses: {}, ...provider });
}
export const providers = () => [...registry.values()];
export const provider = (key) => {
  const found = registry.get(key);
  if (!found) throw new Error(`Unknown search provider: ${key}`);
  return found;
};

const line = (...parts) => parts.filter(Boolean).join(' · ');
const words = { attendance: 'Attendance', completion: 'Completion', expert: 'Expert' };

registerSearchProvider({
  key: 'students', module: 'students', label: 'Students', icon: 'Users', permission: 'students.view',
  model: Student, indexable: { deletedAt: null }, select: 'name email isActive updatedAt', sweep: true,
  statuses: { Active: 'good', Inactive: 'neutral' },
  async prepare(records) {
    const rows = await Enrollment.aggregate([
      { $match: { student: { $in: records.map((r) => r._id) }, partner: { $ne: null } } },
      { $group: { _id: '$student', partners: { $addToSet: '$partner' } } },
    ]);
    return new Map(rows.map((r) => [String(r._id), r.partners]));
  },
  toDocument: (r, partners) => ({
    type: 'Student', refs: [r.email], title: r.name, sub: r.email, status: r.isActive ? 'Active' : 'Inactive', partners: partners.get(String(r._id)) ?? [],
  }),
  dependents: (ids) => [['results', { student: { $in: ids } }]],
  links: { staff: (d) => `/admin/students/${d.recordId}`, partner: (d) => `/partner/students?search=${encodeURIComponent(d.sub)}` },
});
registerSearchProvider({
  key: 'partners', module: 'partners', label: 'Partners', icon: 'Building2', permission: 'partners.view',
  model: Partner, select: 'organizationName contactPerson email status updatedAt',
  statuses: { 'Awaiting approval': 'warn', Active: 'good', Rejected: 'bad', Inactive: 'neutral' },
  toDocument: (r) => ({
    type: 'Partner', refs: [r.email], title: r.organizationName, sub: line(r.contactPerson, r.email),
    status: { pending: 'Awaiting approval', active: 'Active', rejected: 'Rejected', inactive: 'Inactive' }[r.status],
  }),
  dependents: (ids) => [['payments', { partner: { $in: ids } }], ['uploads', { partner: { $in: ids } }]],
  links: { staff: (d) => `/admin/partners/${d.recordId}` },
});
registerSearchProvider({
  key: 'courses', module: 'courses', label: 'Courses', icon: 'BookOpen', permission: 'courses.view',
  model: Course, select: 'title code level isPublished archivedAt updatedAt',
  statuses: { Published: 'good', Draft: 'warn', Archived: 'neutral' },
  toDocument: (r) => ({
    type: 'Course', refId: r.code, refs: [r.code], title: r.title, sub: line(r.code, r.level && r.level[0].toUpperCase() + r.level.slice(1)),
    status: r.archivedAt ? 'Archived' : r.isPublished ? 'Published' : 'Draft', courses: [r._id],
  }),
  dependents: (ids) => [['exams', { course: { $in: ids } }]],
  links: { staff: (d) => `/admin/courses/${d.recordId}`, student: (d, enrolled) => `/student/courses/${enrolled.get(String(d.recordId))}` },
});
registerSearchProvider({
  key: 'exams', module: 'exams', label: 'Exams', icon: 'ClipboardCheck', permission: 'exams.view',
  model: Exam, indexable: { archivedAt: null }, select: 'title course isPublished updatedAt', populate: { path: 'course', select: 'title' },
  statuses: { Published: 'good', Draft: 'warn' },
  // Students reach an exam through its course, and only once it is published.
  toDocument: (r) => ({
    type: 'Exam', title: r.title, sub: line(r.course?.title), status: r.isPublished ? 'Published' : 'Draft', courses: r.isPublished && r.course ? [r.course._id] : [],
  }),
  dependents: (ids) => [['results', { exam: { $in: ids } }]],
  links: { staff: (d) => `/admin/exams/${d.recordId}`, student: () => '/student/exams' },
});
registerSearchProvider({
  key: 'results', module: 'exams', label: 'Exams', icon: 'ClipboardCheck', permission: 'exams.view',
  model: ExamAttempt, indexable: { status: { $ne: 'in_progress' } }, select: 'exam student percentage passed updatedAt',
  populate: [{ path: 'exam', select: 'title' }, { path: 'student', select: 'name' }],
  statuses: { Passed: 'good', 'Not passed': 'bad' }, ownStatus: true,
  toDocument: (r) => ({
    type: 'Exam result', title: r.exam?.title ?? 'Exam', sub: line(r.student?.name, `${r.percentage ?? 0}%`), status: r.passed ? 'Passed' : 'Not passed',
    students: r.student ? [r.student._id] : [], parent: r.exam?._id,
  }),
  links: { staff: (d) => `/admin/exams?tab=results&exam=${d.parent}`, student: () => '/student/results' },
});
registerSearchProvider({
  key: 'certificates', module: 'certificates', label: 'Certificates', icon: 'Award', permission: 'certificates.view',
  model: Certificate, select: 'certificateId student partner type studentName courseName status isCurrent updatedAt',
  statuses: { Valid: 'good', Revoked: 'bad' }, ownStatus: true,
  toDocument: (r) => ({
    type: `${words[r.type]} certificate`, refId: r.certificateId, refs: [r.certificateId], title: r.studentName, sub: line(r.certificateId, r.courseName, words[r.type]),
    status: r.status === 'valid' ? 'Valid' : 'Revoked', partners: r.partner ? [r.partner] : [],
    students: r.isCurrent || r.status === 'valid' ? [r.student] : [], // replaced ones are not on the student's page either
  }),
  links: {
    staff: (d) => `/admin/certificates/${d.recordId}`, partner: (d) => `/partner/certificates?search=${encodeURIComponent(d.refId)}`, student: () => '/student/certificates',
  },
});
registerSearchProvider({
  key: 'payments', module: 'payments', label: 'Payments', icon: 'CreditCard', permission: 'payments.view',
  model: Payment, select: 'orderRef purpose partner amount currency status updatedAt', populate: { path: 'partner', select: 'organizationName' },
  statuses: { Pending: 'warn', Initiated: 'warn', Successful: 'good', Failed: 'bad', Refunded: 'neutral', 'Partially refunded': 'neutral', Cancelled: 'neutral' }, ownStatus: true,
  toDocument: (r) => ({
    type: r.purpose === 'student_upload' ? 'Student upload' : 'Registration fee', refId: r.orderRef, refs: [r.orderRef], title: r.orderRef,
    sub: line(r.partner?.organizationName, formatMoney(r.amount, r.currency)),
    status: { pending: 'Pending', initiated: 'Initiated', successful: 'Successful', failed: 'Failed', refunded: 'Refunded', partially_refunded: 'Partially refunded', cancelled: 'Cancelled' }[r.status],
    partners: r.partner ? [r.partner._id] : [],
  }),
  links: { staff: (d) => `/admin/payments/${d.recordId}`, partner: (d) => `/partner/payments/${d.recordId}` },
});
registerSearchProvider({
  key: 'leads', module: 'leads', label: 'CRM / Leads', icon: 'ListChecks', permission: 'leads.view',
  model: Lead, indexable: { deletedAt: null }, select: 'name email organization source status updatedAt',
  statuses: { New: 'info', Contacted: 'neutral', Interested: 'good', 'Follow-up': 'warn', Converted: 'good', 'Not interested': 'neutral', Closed: 'neutral' },
  toDocument: (r) => ({
    type: 'Lead', refs: [r.email], title: r.name, sub: line(r.email, r.organization, r.source),
    status: { new: 'New', contacted: 'Contacted', interested: 'Interested', follow_up: 'Follow-up', converted: 'Converted', not_interested: 'Not interested', closed: 'Closed' }[r.status],
  }),
  links: { staff: (d) => `/admin/leads?open=${d.recordId}` },
});
registerSearchProvider({
  // Staff see uploads on the partner's page, so they follow that permission.
  key: 'uploads', module: 'uploads', label: 'Uploads', icon: 'Upload', permission: 'partners.view',
  model: ExcelUpload, select: 'partner originalName totalRows status updatedAt', populate: { path: 'partner', select: 'organizationName' },
  statuses: { 'Not confirmed': 'warn', Importing: 'info', Imported: 'good', Cancelled: 'neutral' }, ownStatus: true,
  toDocument: (r) => ({
    type: 'Upload', title: r.originalName || 'Student file', sub: line(r.partner?.organizationName, `${r.totalRows ?? 0} rows`),
    status: { preview: 'Not confirmed', processing: 'Importing', confirmed: 'Imported', cancelled: 'Cancelled' }[r.status],
    partners: r.partner ? [r.partner._id] : [], parent: r.partner?._id,
  }),
  links: { staff: (d) => `/admin/partners/${d.parent}`, partner: (d) => `/partner/uploads/${d.recordId}` },
});
