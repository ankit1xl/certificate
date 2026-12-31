// featureos:export-anywhere@1.0.1
import Certificate from '../../models/Certificate.js';
import Enrollment from '../../models/Enrollment.js';
import ExamAttempt from '../../models/ExamAttempt.js';
import ExcelUpload from '../../models/ExcelUpload.js';
import Notification from '../../models/Notification.js';
import Payment from '../../models/Payment.js';
import { can } from '../../middleware/roleMiddleware.js';
import AppError, { notFound } from '../../utils/AppError.js';
import { ROLES } from '../../utils/constants.js';
import { listExams } from '../examService.js';
import { OPEN_STATUSES } from '../paymentService.js';
import { overview, runReport } from '../reportService.js';
import * as o from '../tables/options.js';

/*
 * Sources that are not lists: the three dashboards, where each panel is a table, and the analytics reports.
 * panels: { key: [label, columns, (data) => rows] }. The first column names the row; the others are measures.
 */
const col = (key, label, type = 'number', options) => ({ key, label, type, ...(options && { options }) });
const name = (key, label, options) => col(key, label, options ? 'enum' : 'text', options);
const measure = name('measure', 'Measure');
const FIGURES = [measure, col('count', 'Count'), col('amount', 'Amount', 'money'), col('share', 'Share', 'percent')];
const figure = (label, count = null, amount = null, share = null) => ({ measure: label, count, amount, share });
/** Zeros are shown, so a type or status nobody has used yet is still a row. */
const tally = (options, found) => options.map(({ value }) => ({ name: value, value: found.find((f) => f._id === value)?.value ?? 0 }));

const forbidden = () => new AppError(403, 'You do not have permission to do this', { code: 'FORBIDDEN' });
const reports = ({ user }) => { if (!user || !can(user, 'reports.view')) throw forbidden(); };
const own = (role, field) => (caller) => { if (caller.user?.role !== role || !caller[field]?._id) throw forbidden(); };

const DASHBOARDS = {
  'dashboard-admin': {
    name: 'Overview', allow: reports, load: overview,
    panels: {
      totals: ['Key figures', FIGURES, ({ totals: t }) => [
        figure('Students', t.students), figure('Active partners', t.partners), figure('Partners awaiting approval', t.pendingPartners), figure('Active courses', t.courses),
        figure('Revenue (after refunds)', null, t.revenue), figure('Certificates', t.certificates), figure('Certificates this month', t.certificatesThisMonth),
        figure('Pending payments', t.pendingPayments, t.pendingAmount), figure('Leads', t.leads), figure('Lead conversion', null, null, t.conversionRate),
      ]],
      certificatesPerMonth: ['Certificates per month', [name('month', 'Month'), col('certificates', 'Certificates')], (d) => d.series],
      revenuePerMonth: ['Revenue per month', [name('month', 'Month'), col('revenue', 'Revenue', 'money')], (d) => d.series],
      certificatesByType: ['Certificates by type', [name('name', 'Type', o.CERTIFICATE_TYPE), col('value', 'Certificates')], (d) => tally(o.CERTIFICATE_TYPE, d.certificatesByType)],
      leadsByStatus: ['Leads by status', [name('name', 'Status', o.LEAD_STATUS), col('value', 'Leads')], (d) => tally(o.LEAD_STATUS, d.leadsByStatus)],
    },
  },
  'dashboard-partner': {
    name: 'Dashboard', allow: own(ROLES.PARTNER, 'partner'),
    async load({ partner: { _id: partner } }) {
      const [students, registered, certificates, payments, uploads, sums] = await Promise.all([
        Enrollment.distinct('student', { partner }), Enrollment.distinct('student', { partner, status: { $in: ['active', 'completed'] } }), Certificate.countDocuments({ partner }),
        Payment.find({ partner }).select('orderRef purpose amount status createdAt').sort({ createdAt: -1, _id: 1 }).limit(6).lean(),
        ExcelUpload.find({ partner, status: { $ne: 'preview' } }).select('originalName createdAt importedRows status').sort({ createdAt: -1, _id: 1 }).limit(6).lean(),
        Payment.aggregate([{ $match: { partner } }, { $group: { _id: { $cond: [{ $in: ['$status', OPEN_STATUSES] }, 'pending', '$status'] }, count: { $sum: 1 }, amount: { $sum: '$amount' } } }]),
      ]);
      const sum = (key) => sums.find((s) => s._id === key) ?? { count: 0, amount: 0 };
      return { students: students.length, registered: registered.length, certificates, payments, uploads, pending: sum('pending'), paid: sum('successful') };
    },
    panels: {
      totals: ['Key figures', FIGURES.slice(0, 3), (d) => [
        figure('Uploaded students', d.students), figure('Registered students', d.registered), figure('Pending payments', d.pending.count, d.pending.amount),
        figure('Completed payments', d.paid.count, d.paid.amount), figure('Certificates', d.certificates),
      ]],
      payments: ['Recent transactions', [name('orderRef', 'Order'), col('purpose', 'For', 'enum', o.PURPOSE), col('createdAt', 'Date', 'date'), col('amount', 'Amount', 'money'), col('status', 'Status', 'enum', o.PAYMENT_STATUS)], (d) => d.payments],
      uploads: ['Upload history', [name('originalName', 'File'), col('createdAt', 'Uploaded', 'date'), col('importedRows', 'Imported'), col('status', 'Status', 'enum', o.UPLOAD_STATUS)], (d) => d.uploads],
    },
  },
  'dashboard-student': {
    name: 'Dashboard', allow: own(ROLES.STUDENT, 'student'),
    async load({ user, student: { _id: student } }) {
      const [courses, certificates, exams, results, activity] = await Promise.all([
        Enrollment.find({ student, status: { $in: ['active', 'completed'] } }).select('course status progressPercent').populate('course', 'title').sort({ updatedAt: -1, _id: 1 }).lean(),
        Certificate.find({ student, $or: [{ isCurrent: true }, { status: 'valid' }] }).select('certificateId courseName type status issueDate').sort({ issueDate: -1, _id: 1 }).lean(),
        listExams(student),
        ExamAttempt.find({ student, status: { $ne: 'in_progress' } }).select('exam percentage passed submittedAt').populate('exam', 'title').sort({ submittedAt: -1, _id: 1 }).limit(5).lean(),
        Notification.find({ user: user._id }).select('subject createdAt').sort({ createdAt: -1, _id: 1 }).limit(8).lean(),
      ]);
      return { courses, certificates, results, activity, exams: exams.filter((e) => !e.passed && !e.blocked) };
    },
    panels: {
      totals: ['Key figures', FIGURES.slice(0, 2), (d) => [
        figure('Enrolled courses', d.courses.length), figure('Completed courses', d.courses.filter((c) => c.status === 'completed').length),
        figure('Pending exams', d.exams.length), figure('Certificates earned', d.certificates.filter((c) => c.status === 'valid').length),
      ]],
      courses: ['Continue learning', [name('course', 'Course'), col('progressPercent', 'Progress', 'percent'), col('status', 'Status', 'enum', o.ENROLLMENT_STATUS)], (d) => d.courses.map((c) => ({ ...c, course: c.course?.title }))],
      exams: ['Pending exams', [name('title', 'Exam'), name('course', 'Course'), col('durationMinutes', 'Time (minutes)')], (d) => d.exams.map((e) => ({ ...e, course: e.course?.title }))],
      results: ['Recent results', [name('exam', 'Exam'), col('submittedAt', 'Finished', 'datetime'), col('percentage', 'Score', 'percent'), col('passed', 'Passed', 'boolean')], (d) => d.results.map((r) => ({ ...r, exam: r.exam?.title }))],
      certificates: ['Certificates', [name('certificateId', 'Certificate ID'), name('courseName', 'Course'), col('type', 'Type', 'enum', o.CERTIFICATE_TYPE), col('issueDate', 'Issued', 'date'), col('status', 'Status', 'enum', o.CERTIFICATE_STATUS)], (d) => d.certificates],
      activity: ['Recent activity', [name('subject', 'Activity'), col('createdAt', 'When', 'datetime')], (d) => d.activity],
    },
  },
};

const asColumn = (c) => ({ ...c, filterable: false, sortable: false, locked: false });
const REPORT = /^report-([a-z-]+)$/;
// The wording of report values matches the report screen.
const REPORT_OPTIONS = { 'certificates-by-type.type': o.CERTIFICATE_TYPE, 'payments.status': o.PAYMENT_STATUS };
const shapes = new Map();
/** A report's columns come with its rows, so they are read once from a day with no data. */
async function reportShape(key) {
  if (!shapes.has(key)) {
    const { title, columns } = await runReport(key, { from: '1970-01-01', to: '1970-01-01' });
    shapes.set(key, { title, columns: columns.map((c) => { const options = REPORT_OPTIONS[`${key}.${c.key}`]; return options ? { ...c, type: 'enum', options } : c; }) });
  }
  return shapes.get(key);
}

export const isVirtual = (key) => Object.hasOwn(DASHBOARDS, key) || REPORT.test(key);
export async function describeVirtual(key, caller) {
  if (Object.hasOwn(DASHBOARDS, key)) {
    const source = DASHBOARDS[key];
    source.allow(caller);
    return { key, name: source.name, itemsLabel: 'Panels', columns: Object.entries(source.panels).map(([k, [label]]) => asColumn(col(k, label, 'panel'))) };
  }
  reports(caller);
  const report = REPORT.exec(key)?.[1];
  if (!report) throw notFound('Report');
  const { title, columns } = await reportShape(report);
  return { key, name: title, itemsLabel: 'Fields', columns: columns.map(asColumn) };
}
/** -> { multi, tables: [{ key, name, columns, rows: [object] }] } */
export async function loadVirtual(key, caller, { columns, params }) {
  const described = await describeVirtual(key, caller);
  if (Object.hasOwn(DASHBOARDS, key)) {
    const { load, panels } = DASHBOARDS[key];
    const data = await load(caller);
    return { multi: true, tables: columns.map((k) => { const [label, cols, rows] = panels[k]; return { key: k, name: label, columns: cols, rows: rows(data) }; }) };
  }
  const { rows } = await runReport(REPORT.exec(key)[1], params);
  return { multi: false, tables: [{ key, name: described.name, columns: columns.map((k) => described.columns.find((c) => c.key === k)), rows }] };
}
