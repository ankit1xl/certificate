// featureos:table-standard-format1@1.8.2
import mongoose from 'mongoose';
import AuditLog from '../../models/AuditLog.js';
import Certificate from '../../models/Certificate.js';
import Course from '../../models/Course.js';
import Enrollment from '../../models/Enrollment.js';
import Exam from '../../models/Exam.js';
import ExamAttempt from '../../models/ExamAttempt.js';
import ExcelUpload from '../../models/ExcelUpload.js';
import Lead from '../../models/Lead.js';
import LoginHistory from '../../models/LoginHistory.js';
import Partner from '../../models/Partner.js';
import Payment from '../../models/Payment.js';
import Pricing from '../../models/Pricing.js';
import PricingHistory from '../../models/PricingHistory.js';
import Question from '../../models/Question.js';
import Session from '../../models/Session.js';
import Student from '../../models/Student.js';
import User from '../../models/User.js';
import VerificationLog from '../../models/VerificationLog.js';
import { can } from '../../middleware/roleMiddleware.js';
import AppError, { notFound } from '../../utils/AppError.js';
import { ADMIN_ROLES, ROLES } from '../../utils/constants.js';
import { escapeRegex } from '../../utils/query.js';
import * as v from '../../validators/index.js';
import { withSharing } from '../certificateService.js';
import { submitExpired } from '../examService.js';
import { getUpload } from '../importService.js';
import * as o from './options.js';

/*
 * A source: { name, itemsLabel, model, scope(caller), base, sort, select, populate, query, dateField, params, columns }
 *   scope    refuses the wrong caller and returns the ownership filter; it is always ANDed with everything else
 *   query    the endpoint's Zod query schema; params says what each of its simple filters does
 *   ignore   params the endpoint accepts but that change nothing (an owner's own scope already decides them)
 *   required { param: { words, model } } parents the list makes no sense without; a missing param is refused, an unknown parent is not found
 *   rows     (caller, params) -> documents, instead of model, for rows stored inside one document. It checks the parent itself; filters and sorts run in memory
 *   hidden   rows left out unless the caller asks for them
 *   decorate adds computed fields to a batch of documents, exactly as the list endpoint returns them
 * A column: { key, label, type, path, options, search } plus, when it is not a plain field:
 *   ref      a field on a referenced document: { chain: [{ path, model }], field }
 *   match    enum value -> MongoDB filter, for a status worked out from several fields
 *   derived  { stages, expr }: a value counted from another collection
 *   sortExpr + uses: an aggregation expression to sort by, and the fields it reads
 *   value    (doc) -> export value, when it is not simply the field
 *   needs    permission without which the column is locked
 */
const forbidden = () => new AppError(403, 'You do not have permission to do this', { code: 'FORBIDDEN' });
const staff = (permission) => ({ user }) => { if (!user || !can(user, permission)) throw forbidden(); return {}; };
// Without the id check a missing profile would turn into an empty filter, which means every row.
const owner = (role, field) => (caller) => {
  const id = caller[field]?._id;
  if (caller.user?.role !== role || !id) throw forbidden();
  return { [field]: id };
};
const partnerOnly = owner(ROLES.PARTNER, 'partner');
const studentOnly = owner(ROLES.STUDENT, 'student');

const col = (key, label, type = 'text', extra = {}) => ({ key, label, type, path: key, ...extra });
const search = { search: true };
const choice = (key, label, options, extra) => col(key, label, 'enum', { options, ...extra });
const ref = (key, label, chain, field, extra) => col(key, label, 'text', { path: `${chain.map((c) => c.path).join('.')}.${field}`, ref: { chain, field }, ...extra });
const STUDENT = [{ path: 'student', model: Student }];
const COURSE = [{ path: 'course', model: Course }];
const PARTNER = [{ path: 'partner', model: Partner }];
const EXAM = [{ path: 'exam', model: Exam }];

const oid = (id) => new mongoose.Types.ObjectId(id);
const byId = (field) => (id) => ({ [field]: oid(id) });
const same = (field) => (value) => ({ [field]: value });
// Free text stays case-sensitive as before, whatever collation the chosen sort brings.
const exact = (field) => (value) => ({ [field]: { $regex: `^${escapeRegex(value)}$` } });

const accountStatus = {
  options: o.ACCOUNT, path: 'isActive', match: { active: () => ({ isActive: true }), inactive: () => ({ isActive: { $ne: true } }) },
  value: (d) => (d.isActive ? 'active' : 'inactive'),
};
const COURSE_MATCH = {
  published: () => ({ archivedAt: null, isPublished: true }), draft: () => ({ archivedAt: null, isPublished: { $ne: true } }), archived: () => ({ archivedAt: { $ne: null } }),
};
const PRICE_MATCH = {
  off: () => ({ isActive: { $ne: true } }),
  scheduled: (now) => ({ isActive: true, effectiveFrom: { $gt: now } }),
  ended: (now) => ({ isActive: true, effectiveFrom: { $not: { $gt: now } }, effectiveTo: { $ne: null, $lte: now } }),
  live: (now) => ({ isActive: true, effectiveFrom: { $not: { $gt: now } }, $or: [{ effectiveTo: null }, { effectiveTo: { $gt: now } }] }),
};
const priceState = (r, now = new Date()) => {
  if (!r.isActive) return 'off';
  if (r.effectiveFrom > now) return 'scheduled';
  return r.effectiveTo && r.effectiveTo <= now ? 'ended' : 'live';
};
const PRIORITY_ORDER = { $indexOfArray: [['low', 'medium', 'high'], '$priority'] };
const entitlementTypes = choice('certificateTypes', 'Certificates', o.CERTIFICATE_TYPE, { path: 'entitlements.certificateType', sortable: false, value: (d) => d.entitlements.map((e) => e.certificateType) });

async function countQuestions(exams) {
  const rows = await Question.aggregate([{ $match: { exam: { $in: exams.map((e) => e._id) } } }, { $group: { _id: '$exam', n: { $sum: 1 } } }]);
  const counts = new Map(rows.map((r) => [String(r._id), r.n]));
  return exams.map((e) => ({ ...e, questionsAdded: counts.get(String(e._id)) ?? 0 }));
}

const certificateColumns = [
  col('studentName', 'Student', 'text', search), col('courseName', 'Course'), col('certificateId', 'Certificate ID', 'text', search),
  choice('type', 'Type', o.CERTIFICATE_TYPE), col('issueDate', 'Issued', 'date'), choice('status', 'Status', o.CERTIFICATE_STATUS), col('revokedReason', 'Revocation reason'), col('revokedAt', 'Revoked on', 'date'),
];
const certificates = {
  name: 'Certificates', model: Certificate, sort: { issueDate: -1 }, select: '-fileKey', populate: { path: 'partner', select: 'organizationName' },
  query: v.certificate.list.query, dateField: 'issueDate',
  params: { type: same('type'), course: byId('course'), partner: byId('partner'), student: byId('student'), status: same('status') },
};
const paymentColumns = [
  col('orderRef', 'Order', 'text', search), choice('purpose', 'For', o.PURPOSE), ref('uploadName', 'Upload', [{ path: 'upload', model: ExcelUpload }], 'originalName'),
  col('createdAt', 'Date', 'date'), col('amount', 'Amount', 'money'), col('refundedAmount', 'Refunded', 'money'),
  choice('method', 'Method', o.PAYMENT_METHOD), choice('status', 'Status', o.PAYMENT_STATUS), col('paidAt', 'Paid on', 'datetime'), col('gatewayPaymentId', 'Payment ID', 'text', search),
];
const payments = {
  name: 'Payments', model: Payment, sort: { createdAt: -1 }, select: '-items -pricingSnapshot',
  populate: [{ path: 'partner', select: 'organizationName' }, { path: 'upload', select: 'originalName' }],
  query: v.payment.list.query, params: {
    status: same('status'), partner: byId('partner'),
    // An order lists the enrollments it pays for, one for each imported row.
    student: async (id) => ({ 'items.enrollment': { $in: await Enrollment.distinct('_id', { student: oid(id) }) } }),
  },
};
const uploadColumns = [
  col('originalName', 'File', 'text', search), col('createdAt', 'Uploaded', 'datetime'), col('totalRows', 'Rows', 'number'), col('validRows', 'Rows ready', 'number'), col('invalidRows', 'Rows with problems', 'number'),
  col('importedRows', 'Imported', 'number'), choice('status', 'Upload', o.UPLOAD_STATUS), col('confirmedAt', 'Confirmed', 'datetime'),
  ref('order', 'Order', [{ path: 'payment', model: Payment }], 'orderRef'), ref('payment', 'Payment', [{ path: 'payment', model: Payment }], 'status', { type: 'enum', options: o.PAYMENT_STATUS }),
  ref('amount', 'Amount', [{ path: 'payment', model: Payment }], 'amount', { type: 'money' }),
];
const uploads = { name: 'Uploads', model: ExcelUpload, populate: { path: 'payment', select: 'orderRef status amount currency' } };
const CERT_LABEL = Object.fromEntries(o.CERTIFICATE_TYPE.map((x) => [x.value, x.label]));
const attemptColumns = [
  col('attemptNumber', 'Attempt', 'number'), col('submittedAt', 'Finished', 'datetime'), col('score', 'Marks', 'number'), col('totalMarks', 'Total marks', 'number'),
  col('percentage', 'Score', 'percent'), col('passingPercent', 'Pass mark', 'percent'), col('passed', 'Passed', 'boolean'), choice('status', 'Submitted by', o.ATTEMPT_STATUS),
];
const FINISHED = { status: { $ne: 'in_progress' } };

export const SOURCES = {
  'admin-students': {
    name: 'Students', model: Student, scope: staff('students.view'), base: { deletedAt: null }, query: v.student.list.query,
    params: {
      status: (s) => accountStatus.match[s](), source: same('source'),
      enrolled: async ({ course, partner }) => ({ _id: { $in: await Enrollment.distinct('student', { ...(course && { course: oid(course) }), ...(partner && { partner: oid(partner) }) }) } }),
    },
    together: { enrolled: ['course', 'partner'] },
    columns: [
      col('name', 'Name', 'text', search), col('email', 'Email', 'text', search), col('phone', 'Phone', 'text', search), col('address', 'Address'),
      choice('source', 'Source', o.STUDENT_SOURCE), col('createdAt', 'Added', 'date'), col('status', 'Status', 'enum', accountStatus),
    ],
  },
  'admin-enrollments': {
    name: 'Enrolled students', itemsLabel: 'enrollments', model: Enrollment, scope: staff('students.view'), query: v.enrollment.list.query,
    populate: [{ path: 'student', select: 'name email' }, { path: 'course', select: 'title eligibility' }, { path: 'partner', select: 'organizationName' }],
    params: { course: byId('course'), student: byId('student'), partner: byId('partner'), status: same('status') },
    columns: [
      ref('student', 'Student', STUDENT, 'name', search), ref('email', 'Email', STUDENT, 'email', search), ref('course', 'Course', COURSE, 'title'), ref('partner', 'Partner', PARTNER, 'organizationName'),
      entitlementTypes, col('progressPercent', 'Progress', 'percent'), col('sessionsAttended', 'Sessions attended', 'number'), col('attendancePercent', 'Attendance', 'percent'),
      choice('status', 'Status', o.ENROLLMENT_STATUS), col('createdAt', 'Enrolled', 'date'), col('completedAt', 'Completed on', 'date'),
    ],
  },
  'admin-partners': {
    name: 'Partners', model: Partner, scope: staff('partners.view'), query: v.partner.list.query, params: { status: same('status') },
    columns: [
      col('organizationName', 'Organization', 'text', search), col('organizationType', 'Type'), col('contactPerson', 'Contact', 'text', search), col('email', 'Email', 'text', search), col('phone', 'Phone'),
      col('address', 'Address'), col('gstNumber', 'GST number'), col('createdAt', 'Applied', 'date'), col('approvedAt', 'Approved', 'date'), choice('status', 'Status', o.PARTNER_STATUS), col('statusReason', 'Status reason'),
    ],
  },
  'admin-courses': {
    name: 'Courses', model: Course, scope: staff('courses.view'), select: '-materials.body -materials.quiz -description', query: v.course.list.query,
    hidden: ({ asked }) => (asked.has('status') ? {} : { archivedAt: null }), params: { status: (s) => COURSE_MATCH[s]() },
    columns: [
      col('title', 'Course', 'text', search), col('code', 'Code', 'text', search), choice('level', 'Level', o.LEVEL), col('durationHours', 'Duration (hours)', 'number'),
      choice('certificateTypes', 'Certificates', o.CERTIFICATE_TYPE, { sortable: false }), choice('partnerAccess', 'Partners', o.PARTNER_ACCESS),
      choice('status', 'Status', o.COURSE_STATUS, {
        match: COURSE_MATCH, value: (c) => (c.archivedAt ? 'archived' : c.isPublished ? 'published' : 'draft'), uses: ['archivedAt', 'isPublished'],
        sortExpr: { $switch: { branches: [{ case: { $gt: ['$archivedAt', null] }, then: 2 }, { case: '$isPublished', then: 0 }], default: 1 } },
      }),
      col('createdAt', 'Added', 'date'), col('updatedAt', 'Last changed', 'date'),
    ],
  },
  'admin-exams': {
    name: 'Exams', model: Exam, scope: staff('exams.view'), base: { archivedAt: null }, populate: { path: 'course', select: 'title' }, query: v.exam.list.query,
    params: { course: byId('course') }, decorate: countQuestions,
    columns: [
      col('title', 'Exam', 'text', search), ref('course', 'Course', COURSE, 'title'), col('questionCount', 'Questions used', 'number'),
      col('questionsAdded', 'Questions added', 'number', {
        derived: { stages: [{ $lookup: { from: Question.collection.name, localField: '_id', foreignField: 'exam', pipeline: [{ $project: { _id: 1 } }], as: '_questions' } }], expr: { $size: '$_questions' } },
      }),
      col('durationMinutes', 'Time (minutes)', 'number'), col('passingPercent', 'Pass mark', 'percent'), col('maxAttempts', 'Attempts allowed', 'number'),
      col('availableFrom', 'Opens', 'date'), col('availableTo', 'Closes', 'date'),
      choice('status', 'Status', o.EXAM_STATUS, {
        path: 'isPublished', match: { published: () => ({ isPublished: true }), draft: () => ({ isPublished: { $ne: true } }) }, value: (e) => (e.isPublished ? 'published' : 'draft'),
      }),
      col('createdAt', 'Added', 'date'),
    ],
  },
  'admin-exam-results': {
    name: 'Exam results', itemsLabel: 'results', model: ExamAttempt, scope: staff('exams.view'), base: FINISHED, sort: { submittedAt: -1 }, select: '-questions',
    populate: [{ path: 'student', select: 'name email' }, { path: 'exam', select: 'title' }], query: v.exam.results.query, dateField: 'submittedAt',
    params: { exam: byId('exam'), student: byId('student'), passed: (p) => ({ passed: p === 'true' }) },
    columns: [
      ref('student', 'Student', STUDENT, 'name', search), ref('email', 'Email', STUDENT, 'email', search), ref('exam', 'Exam', EXAM, 'title', search),
      ref('course', 'Course', [...EXAM, ...COURSE], 'title'), ...attemptColumns,
    ],
  },
  'admin-certificates': {
    ...certificates, scope: staff('certificates.view'),
    columns: [
      ...certificateColumns, ref('partner', 'Partner', PARTNER, 'organizationName'), choice('source', 'How it was issued', o.CERTIFICATE_SOURCE),
      ref('studentEmail', 'Student email', STUDENT, 'email', { needs: 'students.view' }),
    ],
  },
  'admin-verifications': {
    name: 'Verification log', itemsLabel: 'checks', model: VerificationLog, scope: staff('certificates.view'), select: '-ipHash', query: v.certificate.logs.query,
    params: { certificate: byId('certificate'), result: same('result') },
    columns: [
      col('queriedId', 'ID entered', 'text', search), choice('result', 'Result', o.VERIFY_RESULT), choice('method', 'How', o.VERIFY_METHOD), col('createdAt', 'When', 'datetime'),
      ref('student', 'Student', [{ path: 'certificate', model: Certificate }], 'studentName'), ref('course', 'Course', [{ path: 'certificate', model: Certificate }], 'courseName'), col('userAgent', 'Device'),
    ],
  },
  'admin-pricing': {
    name: 'Prices', model: Pricing, scope: staff('pricing.view'), base: { deletedAt: null }, sort: { kind: 1, createdAt: -1 },
    populate: [{ path: 'course', select: 'title' }, { path: 'partner', select: 'organizationName' }], query: v.pricing.list.query, params: { kind: same('kind'), partner: byId('partner') },
    columns: [
      col('name', 'Name', 'text', search), choice('kind', 'Kind', o.PRICE_KIND), col('value', 'Price', 'number'), choice('valueType', 'Calculated as', o.VALUE_TYPE),
      ref('partner', 'Partner', PARTNER, 'organizationName'), ref('course', 'Course', COURSE, 'title'), choice('certificateType', 'Certificate', o.CERTIFICATE_TYPE), col('minQuantity', 'From quantity', 'number'),
      col('effectiveFrom', 'Starts', 'date'), col('effectiveTo', 'Ends', 'date'),
      choice('state', 'State', o.PRICE_STATE, {
        match: PRICE_MATCH, value: (r) => priceState(r), uses: ['isActive', 'effectiveFrom', 'effectiveTo'],
        sortExpr: { $switch: { branches: [
          { case: { $ne: ['$isActive', true] }, then: 3 }, { case: { $gt: ['$effectiveFrom', '$$NOW'] }, then: 1 },
          { case: { $and: [{ $gt: ['$effectiveTo', null] }, { $lte: ['$effectiveTo', '$$NOW'] }] }, then: 2 }], default: 0 } },
      }),
    ],
  },
  'admin-payments': {
    ...payments, scope: staff('payments.view'),
    columns: [...paymentColumns, ref('partner', 'Partner', PARTNER, 'organizationName'), col('offlineReference', 'Offline reference'), col('failureReason', 'Failure reason'), col('needsReview', 'Needs review'),
      ref('partnerEmail', 'Partner email', PARTNER, 'email', { needs: 'partners.view' })],
  },
  'admin-leads': {
    name: 'Leads', model: Lead, scope: staff('leads.view'), base: { deletedAt: null }, select: '-notes -history', populate: [{ path: 'assignedTo', select: 'name' }, { path: 'course', select: 'title' }],
    query: v.lead.list.query, params: { status: same('status'), source: exact('source'), assignedTo: byId('assignedTo') },
    columns: [
      col('name', 'Name', 'text', search), col('email', 'Email', 'text', search), col('phone', 'Phone', 'text', search), col('organization', 'Organization', 'text', search), col('source', 'Source'),
      choice('enquiryType', 'Enquiry', o.ENQUIRY), ref('course', 'Course', COURSE, 'title'), col('message', 'Message'), choice('status', 'Status', o.LEAD_STATUS),
      choice('priority', 'Priority', o.PRIORITY, { sortExpr: PRIORITY_ORDER, uses: ['priority'] }), ref('assignedTo', 'Assigned to', [{ path: 'assignedTo', model: User }], 'name'),
      col('followUpAt', 'Follow-up', 'date'), col('createdAt', 'Received', 'date'), col('convertedAt', 'Converted', 'date'),
    ],
  },
  'admin-audit': {
    name: 'Audit log', itemsLabel: 'entries', model: AuditLog, scope: staff('settings.view'), select: '-before -after', query: v.admin.audit.query,
    params: { entityType: exact('entityType'), entityId: exact('entityId'), actor: byId('actor'),
      partner: async (id) => ({ $or: [{ entityType: 'Partner', entityId: id }, ...(await Partner.find({ _id: id }).select('user').lean()).map((p) => ({ actor: p.user }))] }),
    },
    columns: [
      col('createdAt', 'When', 'datetime'), col('actorName', 'Who', 'text', search), col('action', 'Action', 'text', search), choice('entityType', 'Area', o.AUDIT_AREA),
      col('summary', 'Details', 'text', search), col('ip', 'IP address'),
    ],
  },
  'admin-staff': {
    name: 'Staff', itemsLabel: 'staff members', model: User, sort: { role: -1, name: 1 }, select: 'name email role permissions isActive lastLoginAt createdAt',
    scope: ({ user }) => { if (user?.role !== ROLES.SUPER_ADMIN) throw forbidden(); return {}; }, base: { role: { $in: ADMIN_ROLES } }, query: v.admin.list.query, params: {},
    columns: [
      col('name', 'Name', 'text', search), col('email', 'Email', 'text', search), choice('role', 'Role', o.STAFF_ROLE), col('permissions', 'Access', 'text', { sortable: false }),
      col('lastLoginAt', 'Last sign-in', 'datetime'), col('status', 'Status', 'enum', accountStatus), col('createdAt', 'Added', 'date'),
    ],
  },
  'partner-students': {
    name: 'Students', model: Enrollment, scope: partnerOnly, query: v.admin.list.query, params: {},
    select: 'student course status entitlements progressPercent attendancePercent createdAt', populate: [{ path: 'student', select: 'name email phone' }, { path: 'course', select: 'title' }],
    columns: [
      ref('student', 'Student', STUDENT, 'name', search), ref('email', 'Email', STUDENT, 'email', search), ref('phone', 'Phone', STUDENT, 'phone'), ref('course', 'Course', COURSE, 'title'), entitlementTypes,
      col('progressPercent', 'Progress', 'percent'), col('attendancePercent', 'Attendance', 'percent'), choice('status', 'Status', o.ENROLLMENT_STATUS), col('createdAt', 'Added', 'date'),
    ],
  },
  'partner-payments': { ...payments, scope: partnerOnly, select: '-items -pricingSnapshot -needsReview', ignore: ['partner'], columns: paymentColumns },
  'partner-certificates': { ...certificates, scope: partnerOnly, ignore: ['partner'], columns: certificateColumns },
  'partner-uploads': {
    ...uploads, scope: partnerOnly, query: v.admin.list.query, params: {}, columns: uploadColumns,
  },
  'admin-uploads': {
    ...uploads, scope: staff('partners.view'), select: '-fileHash', populate: [uploads.populate, { path: 'partner', select: 'organizationName' }], query: v.upload.list.query,
    // An unconfirmed file is still the partner's draft.
    hidden: ({ asked }) => (asked.has('status') ? {} : { status: { $ne: 'preview' } }), params: { partner: byId('partner'), status: same('status') },
    columns: [...uploadColumns, ref('partner', 'Partner', PARTNER, 'organizationName')],
  },
  'upload-rows': {
    name: 'Upload rows', itemsLabel: 'rows', query: v.upload.rows.query, required: { upload: { words: 'an upload' } },
    scope: (caller) => (caller.user?.role === ROLES.PARTNER ? partnerOnly(caller) : staff('partners.view')(caller)),
    rows: async (caller, { upload, valid }) => {
      const own = caller.user.role === ROLES.PARTNER;
      const partner = own ? caller.partner._id : (await ExcelUpload.findById(upload).select('partner').lean())?.partner;
      if (!partner) throw notFound('Upload');
      const { rows } = (await getUpload(partner, upload)).upload;
      // Rows have no id of their own; the row number is unique within the file.
      return rows.filter((r) => valid === undefined || Boolean(r.valid) === (valid === 'true')).map((r) => ({ ...r, _id: String(r.rowNumber).padStart(24, '0') }));
    },
    columns: [
      col('rowNumber', 'Row', 'number'), col('name', 'Student', 'text', search), col('email', 'Email', 'text', search), col('phone', 'Phone', 'text', search), col('course', 'Course', 'text', search),
      col('certificateType', 'Certificate', 'text', { value: (r) => CERT_LABEL[r.certificateType] ?? r.certificateType }), col('valid', 'Ready', 'boolean'),
      col('problems', 'Problems', 'text', { ...search, value: (r) => (r.problems ?? []).join('; ') }), col('notes', 'Notes', 'text', { value: (r) => (r.notes ?? []).join('; ') }),
    ],
  },
  'partner-courses': {
    name: 'Courses', model: Course, sort: { title: 1 }, select: 'title code certificateTypes', base: { isPublished: true, archivedAt: null }, query: v.admin.list.query, params: {},
    // The same rule as Course.isOpenToPartner.
    scope: (caller) => ({ $or: [{ partnerAccess: { $ne: 'assigned' } }, { assignedPartners: partnerOnly(caller).partner }] }),
    columns: [col('title', 'Course', 'text', search), col('code', 'Code', 'text', search), choice('certificateTypes', 'Certificates', o.CERTIFICATE_TYPE, { sortable: false })],
  },
  // Holds the correct answers, so nobody but exam staff may ever read it.
  'admin-exam-questions': {
    name: 'Questions', model: Question, scope: staff('exams.view'), sort: { createdAt: 1 }, query: v.exam.questions.query, required: { exam: { words: 'an exam', model: Exam } }, params: { exam: byId('exam') },
    columns: [
      col('text', 'Question', 'text', search), col('options', 'Options', 'text', { ...search, sortable: false, value: (q) => q.options.join('; ') }),
      col('answer', 'Correct answer', 'text', { derived: { stages: [], expr: { $arrayElemAt: ['$options', '$correctIndex'] } }, uses: ['options', 'correctIndex'], value: (q) => q.options[q.correctIndex] }),
      col('marks', 'Marks', 'number'), col('createdAt', 'Added', 'date'),
    ],
  },
  'admin-price-history': {
    name: 'Price history', itemsLabel: 'changes', model: PricingHistory, scope: staff('pricing.view'), sort: { version: -1 }, populate: { path: 'changedBy', select: 'name' }, query: v.pricing.history.query,
    required: { price: { words: 'a price', model: Pricing } }, params: { price: byId('pricing') },
    columns: [
      col('createdAt', 'When', 'datetime'), ref('changedBy', 'Who', [{ path: 'changedBy', model: User }], 'name', search), choice('change', 'Change', o.PRICE_CHANGE), col('price', 'Price', 'number', { path: 'snapshot.value' }),
      choice('valueType', 'Calculated as', o.VALUE_TYPE, { path: 'snapshot.valueType' }), col('active', 'Active', 'boolean', { path: 'snapshot.isActive' }), col('name', 'Name', 'text', { path: 'snapshot.name', ...search }),
      col('effectiveFrom', 'Starts', 'date', { path: 'snapshot.effectiveFrom' }), col('effectiveTo', 'Ends', 'date', { path: 'snapshot.effectiveTo' }), col('version', 'Version', 'number'),
    ],
  },
  'admin-payment-refunds': {
    name: 'Refunds', query: v.payment.refunds.query, dateField: 'at', scope: staff('payments.view'), required: { payment: { words: 'a payment' } },
    rows: async (_caller, { payment }) => {
      const found = await Payment.findById(payment).select('refunds').populate('refunds.by', 'name').lean();
      if (!found) throw notFound('Payment');
      return found.refunds.map(({ key: _key, ...refund }) => refund);
    },
    columns: [col('at', 'Date', 'datetime'), col('reason', 'Reason', 'text', search), col('gatewayRefundId', 'Refund ID', 'text', search), col('amount', 'Amount', 'money'), col('by', 'Recorded by', 'text', { path: 'by.name' })],
  },
  'student-results': {
    name: 'Exam results', itemsLabel: 'results', model: ExamAttempt, scope: studentOnly, base: FINISHED, sort: { submittedAt: -1 }, select: '-questions', dateField: 'submittedAt',
    populate: { path: 'exam', select: 'title course', populate: { path: 'course', select: 'title' } }, query: v.admin.list.query, params: {},
    prepare: ({ student }) => submitExpired({ student: student._id }),
    columns: [ref('exam', 'Exam', EXAM, 'title', search), ref('course', 'Course', [...EXAM, ...COURSE], 'title', search), ...attemptColumns],
  },
  'student-certificates': {
    name: 'Certificates', model: Certificate, scope: studentOnly, base: { $or: [{ isCurrent: true }, { status: 'valid' }] }, sort: { issueDate: -1 }, select: '-fileKey -issuedBy', dateField: 'issueDate',
    query: v.admin.list.query, params: {}, decorate: (docs) => docs.map(withSharing),
    columns: certificateColumns.map((c) => (c.key === 'courseName' ? { ...c, search: true } : c)),
  },
  // Reads named fields only: the token hashes of a session must never leave the server.
  'my-devices': {
    name: 'Signed-in devices', itemsLabel: 'devices', model: Session, sort: { updatedAt: -1 }, select: 'ip userAgent createdAt updatedAt', dateField: 'updatedAt', query: v.admin.list.query, params: {},
    scope: ({ user }) => { if (!user?._id) throw forbidden(); return { user: user._id, revokedAt: null, expiresAt: { $gt: new Date() } }; },
    decorate: (sessions, { sessionId }) => sessions.map((s) => ({ ...s, current: String(s._id) === String(sessionId) })),
    columns: [col('userAgent', 'Device', 'text', search), col('ip', 'IP address', 'text', search), col('createdAt', 'Signed in', 'datetime'), col('updatedAt', 'Last active', 'datetime')],
  },
  'my-logins': {
    name: 'Sign-ins', model: LoginHistory, select: 'success reason ip userAgent createdAt', query: v.admin.list.query, params: {},
    scope: ({ user }) => { if (!user?._id) throw forbidden(); return { user: user._id }; },
    columns: [col('createdAt', 'When', 'datetime'), col('success', 'Signed in', 'boolean'), col('reason', 'Reason'), col('ip', 'IP address', 'text', search), col('userAgent', 'Device', 'text', search)],
  },
};
