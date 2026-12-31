/* featureos:scheduled-reports-module@1.0.8 */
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
import Student from '../../models/Student.js';
import User from '../../models/User.js';
import VerificationLog from '../../models/VerificationLog.js';
import { OPEN_STATUSES, PAID_STATUSES } from '../paymentService.js';
import { ownRecords, ownRows } from './scope.js';
import { capital, change, duration, lessLine, number, pct, plural, rateLine, ratio, rupees, sumLine, zeroReason } from './words.js';

const DASH = '"—" means unknown: never entered, or nothing to divide. It does not mean zero.';
const col = (key, label, type, note, width) => ({ key, label, type, note, ...(width && { width }) });
const within = (p) => ({ $gte: p.from, $lt: p.to });
const key = (v) => String(v ?? '');
const top = (rows, name, value, show = number) => rows.filter((r) => r[value] > 0).slice(0, 3).map((r) => `${r[name]}: ${show(r[value])}`);
const names = async (model, ids, field) => new Map((await model.find({ _id: { $in: ids } }).select(field).lean()).map((d) => [key(d._id), d[field]]));
const DIRECT = 'No partner (added by staff)';
const sumIf = (field, value) => ({ $sum: { $cond: [{ $eq: [`$${field}`, value] }, 1, 0] } });
const total = (rows, k) => rows.reduce((s, r) => s + r[k], 0);
const scopeNote = (ctx) => (ctx.scope.picks.size ? ' Only the chosen people count.' : '');

/** The extra "by partner" table that only a report above one partner carries. */
async function partnerTable(ctx, rows, columns) {
  if (!ctx.scope.many) return null;
  const labels = await names(Partner, rows.map((r) => r._id).filter(Boolean), 'organizationName');
  return { title: 'By partner', columns: [col('partner', 'Partner', 'text', 'The partner whose students these are.', 34), ...columns], rows: rows.map((r) => ({ ...r, partner: labels.get(key(r._id)) ?? DIRECT })) };
}

const students = {
  key: 'students', group: 'learning', label: 'New students', permission: 'students.view', source: 'Students screen, by the date each student was added', rowIs: 'One student',
  description: 'How many students were added, and who they are.', chosenDescription: 'How many of their people joined, and who they are.',
  async run(ctx) {
    const { period, scope } = ctx;
    let list; let before;
    if (!scope.partners) {
      const base = { createdAt: within(period) };
      [list, before] = await Promise.all([Student.find(base).select('name source createdAt deletedAt isActive').sort({ createdAt: -1, _id: 1 }).lean(), Student.countDocuments({ createdAt: within(period.previous) })]);
      list = list.map((s) => ({ ...s, at: s.createdAt }));
    } else {
      // A partner's student is new on the day that partner first enrolled them.
      const first = await Enrollment.aggregate([{ $match: ownRows(scope) }, { $group: { _id: '$student', at: { $min: '$createdAt' } } }, { $match: { at: { $gte: period.previous.from, $lt: period.to } } }, { $sort: { at: -1, _id: 1 } }]);
      const now = first.filter((f) => f.at >= period.from);
      before = first.length - now.length;
      const docs = new Map((await Student.find({ _id: { $in: now.map((f) => f._id) } }).select('name source deletedAt isActive').lean()).map((s) => [key(s._id), s]));
      list = now.map((f) => ({ name: 'Deleted member', source: null, ...docs.get(key(f._id)), at: f.at }));
    }
    const rows = list.map((s) => ({
      name: s.name || 'Deleted member', added: s.at, source: s.source === 'self' ? 'Signed up' : s.source === 'admin' ? 'Staff' : s.source ? 'Partner' : null,
      status: s.deletedAt ? 'Left' : s.isActive === false ? 'Off' : 'Active', why: s.deletedAt ? 'The account was deleted; the record is kept.' : s.isActive === false ? 'Staff turned the account off.' : 'The account can sign in.',
    }));
    const by = (s) => rows.filter((r) => r.source === s).length;
    return {
      value: rows.length, before, meaning: scope.partners ? 'students enrolled by the partner for the first time' : 'student accounts added',
      formulas: [sumLine('New students', [['added by partners', by('Partner')], ['added by staff', by('Staff')], ['signed up themselves', by('Signed up')], ...(by(null) ? [['source not kept', by(null)]] : [])])],
      sentence: rows.length ? `${plural(rows.length, 'new student')}${by('Partner') ? `, ${number(by('Partner'))} of them through partners` : ''}.` : null,
      zero: () => (scope.partners ? zeroReason(Enrollment, 'createdAt', ownRows(scope), { ...ctx, things: 'enrollments' }) : zeroReason(Student, 'createdAt', {}, { ...ctx, things: 'students' })),
      top: rows.slice(0, 3).map((r) => r.name),
      tables: [{ title: 'New students', columns: [col('name', 'Student', 'text', 'The name on the student record. A deleted student keeps their name.', 30), col('added', 'Added', 'date', 'The day the student was added, in the report\'s time zone.'), col('source', 'Added by', 'text', 'Partner: through an Excel upload. Staff: by hand. Signed up: on the website.'), col('status', 'Status', 'status', 'Active, Off or Left, as it is when the report is made.'), col('why', 'Why this status', 'text', 'What makes the student Active, Off or Left.', 38)], rows }],
    };
  },
  about: { why: 'A fall here shows up as fewer enrollments and certificates a few weeks later.', how: 'Every student record added in the dates is counted once, including students deleted since.', elsewhere: 'Overview shows total students and leaves out deleted ones, so its total can be lower.' },
};

const enrollments = {
  key: 'enrollments', group: 'learning', label: 'Enrollments', permission: 'students.view', source: 'Enrollments on the Students screen', rowIs: 'One course',
  description: 'How many course places were given out, and how far those students are.', chosenDescription: 'How many of their people started a course, and how far they are.',
  async run(ctx) {
    const match = { $and: [ownRows(ctx.scope), { createdAt: within(ctx.period) }] };
    const fields = { total: { $sum: 1 }, active: sumIf('status', 'active'), completed: sumIf('status', 'completed'), waiting: sumIf('status', 'pending_payment'), cancelled: sumIf('status', 'cancelled') };
    const [byCourse, byPartner, before] = await Promise.all([
      Enrollment.aggregate([{ $match: match }, { $group: { _id: '$course', ...fields } }, { $sort: { total: -1, _id: 1 } }]),
      ctx.scope.many ? Enrollment.aggregate([{ $match: match }, { $group: { _id: '$partner', ...fields } }, { $sort: { total: -1, _id: 1 } }]) : [],
      Enrollment.countDocuments({ $and: [ownRows(ctx.scope), { createdAt: within(ctx.period.previous) }] }),
    ]);
    const labels = await names(Course, byCourse.map((r) => r._id), 'title');
    const rows = byCourse.map((r) => ({ ...r, course: labels.get(key(r._id)) ?? 'Deleted course' }));
    const cols = [col('total', 'Enrolled', 'number', 'Course places given out in the dates.'), col('active', 'In progress', 'number', 'Of those, still working through the course now.'), col('completed', 'Completed', 'number', 'Of those, finished now.'), col('waiting', 'Awaiting payment', 'number', 'Of those, held until the partner pays the order.'), col('cancelled', 'Cancelled', 'number', 'Of those, cancelled by staff.')];
    const n = { total: total(rows, 'total'), active: total(rows, 'active'), completed: total(rows, 'completed'), waiting: total(rows, 'waiting'), cancelled: total(rows, 'cancelled') };
    return {
      value: n.total, before, meaning: 'course places given out',
      formulas: [sumLine('Enrollments', [['in progress', n.active], ['completed', n.completed], ['awaiting payment', n.waiting], ['cancelled', n.cancelled]])],
      sentence: n.total ? `${plural(n.total, 'enrollment')} in ${plural(rows.length, 'course')}: ${number(n.completed)} completed, ${number(n.active)} in progress, ${number(n.waiting)} awaiting payment.` : null,
      zero: () => zeroReason(Enrollment, 'createdAt', ownRows(ctx.scope), { ...ctx, things: 'enrollments' }),
      top: top(rows, 'course', 'total'),
      tables: [{ title: 'By course', columns: [col('course', 'Course', 'text', 'The course the student was enrolled in.', 36), ...cols], rows }, await partnerTable(ctx, byPartner, cols)],
    };
  },
  about: { why: 'It shows demand by course, and orders that stop students from starting.', how: 'Every enrollment created in the dates is counted once and shown with its status now.', elsewhere: 'Reports > Student enrollment leaves out cancelled ones; this counts them in their own column.' },
};

const exams = {
  key: 'exams', group: 'learning', label: 'Exam results', permission: 'exams.view', source: 'Exam results screen', rowIs: 'One exam',
  description: 'How many exams were taken, and how many were passed.', chosenDescription: 'How many exams their people took, and how many they passed.',
  async run(ctx) {
    const scoped = (p) => [{ $match: { status: { $in: ['submitted', 'auto_submitted'] }, submittedAt: within(p) } }, ...(ctx.scope.partners ? [{ $lookup: { from: Enrollment.collection.name, localField: 'enrollment', foreignField: '_id', as: 'e' } }, { $match: ownRows(ctx.scope, 'e.') }] : [])];
    const [list, prior] = await Promise.all([
      ExamAttempt.aggregate([...scoped(ctx.period), { $group: { _id: '$exam', taken: { $sum: 1 }, passed: sumIf('passed', true), score: { $avg: '$percentage' } } }, { $sort: { taken: -1, _id: 1 } }]),
      ExamAttempt.aggregate([...scoped(ctx.period.previous), { $count: 'n' }]),
    ]);
    const labels = await names(Exam, list.map((r) => r._id), 'title');
    const rows = list.map((r) => ({ exam: labels.get(key(r._id)) ?? 'Deleted exam', taken: r.taken, passed: r.passed, failed: r.taken - r.passed, rate: ratio(r.passed, r.taken), score: r.score === null ? null : r.score / 100 }));
    const taken = total(rows, 'taken'); const passed = total(rows, 'passed');
    return {
      value: taken, before: prior[0]?.n ?? 0, meaning: taken ? `exams taken, ${number(passed)} passed` : 'exams taken',
      formulas: [sumLine('Exams taken', [['passed', passed], ['not passed', taken - passed]]), rateLine('Pass rate', ['exams passed', passed], ['exams taken', taken])],
      sentence: taken ? `${plural(taken, 'exam')} taken and ${number(passed)} passed, a pass rate of ${pct(ratio(passed, taken))}.` : null,
      zero: async () => ((await ExamAttempt.exists({ status: { $ne: 'in_progress' } })) ? 'No exam was handed in during these dates.' : 'No exam has ever been handed in.'),
      top: top(rows, 'exam', 'taken'),
      tables: [{ title: 'By exam', columns: [col('exam', 'Exam', 'text', 'The exam\'s title.', 36), col('taken', 'Taken', 'number', 'Attempts handed in, or closed when time ran out.'), col('passed', 'Passed', 'number', 'Attempts at or above the pass mark.'), col('failed', 'Not passed', 'number', 'Attempts below the pass mark.'), col('rate', 'Pass rate', 'percent', 'Passed divided by taken.'), col('score', 'Average score', 'percent', 'The average score of the attempts.')], rows }],
    };
  },
  about: { why: 'A low pass rate points at the course or the questions, not only the students.', how: 'Every attempt handed in during the dates is counted. Two attempts by one student count as two.', elsewhere: 'Exam results lists the same attempts one by one.' },
};

const certificates = {
  key: 'certificates', group: 'certificates', label: 'Certificates issued', permission: 'certificates.view', source: 'Certificates screen, by date of issue', rowIs: 'One course',
  description: 'How many certificates were issued, by course and type.', chosenDescription: 'How many certificates their people earned, by course and type.',
  async run(ctx) {
    const match = (p) => ({ $and: [ownRows(ctx.scope), { issueDate: within(p) }] });
    const fields = { total: { $sum: 1 }, attendance: sumIf('type', 'attendance'), completion: sumIf('type', 'completion'), expert: sumIf('type', 'expert'), revoked: sumIf('status', 'revoked') };
    const [byCourse, byPartner, before] = await Promise.all([
      Certificate.aggregate([{ $match: match(ctx.period) }, { $sort: { issueDate: 1 } }, { $group: { _id: '$course', course: { $last: '$courseName' }, ...fields } }, { $sort: { total: -1, _id: 1 } }]),
      ctx.scope.many ? Certificate.aggregate([{ $match: match(ctx.period) }, { $group: { _id: '$partner', ...fields } }, { $sort: { total: -1, _id: 1 } }]) : [],
      Certificate.countDocuments(match(ctx.period.previous)),
    ]);
    const cols = [col('total', 'Issued', 'number', 'Certificates with a date of issue in the dates, reissues included.'), col('attendance', 'Attendance', 'number', 'Issued for coming to enough sessions.'), col('completion', 'Completion', 'number', 'Issued for finishing the course.'), col('expert', 'Expert', 'number', 'Issued for passing the expert exam.'), col('revoked', 'Revoked since', 'number', 'Of those issued, how many are no longer valid now.')];
    const n = Object.fromEntries(['total', 'attendance', 'completion', 'expert', 'revoked'].map((k) => [k, total(byCourse, k)]));
    return {
      value: n.total, before, meaning: n.revoked ? `certificates issued, ${number(n.revoked)} revoked since` : 'certificates issued',
      formulas: [sumLine('Certificates issued', [['attendance', n.attendance], ['completion', n.completion], ['expert', n.expert]]), lessLine('Still valid', ['certificates issued', n.total], ['revoked since', n.revoked])],
      sentence: n.total ? `${plural(n.total, 'certificate')} issued: ${number(n.attendance)} attendance, ${number(n.completion)} completion, ${number(n.expert)} expert.` : null,
      zero: () => zeroReason(Certificate, 'issueDate', ownRows(ctx.scope), { ...ctx, things: 'certificates' }),
      top: top(byCourse, 'course', 'total'),
      tables: [{ title: 'By course', columns: [col('course', 'Course', 'text', 'The course name printed on the certificate.', 36), ...cols], rows: byCourse }, await partnerTable(ctx, byPartner, cols)],
    };
  },
  about: { why: 'Certificates are what students and partners pay for.', how: 'Every certificate whose date of issue is in the dates is counted once.', elsewhere: 'Reports > Certificates by type and by course use the same rule.' },
};

const verifications = {
  key: 'verifications', group: 'certificates', label: 'Certificate checks', permission: 'certificates.view', source: 'Verification log on the Certificates screen', rowIs: 'One certificate',
  description: 'How often people looked up a certificate, and what they were told.', chosenDescription: 'How often people looked up their certificates.',
  async run(ctx) {
    const join = [{ $lookup: { from: Certificate.collection.name, localField: 'certificate', foreignField: '_id', as: 'c' } }];
    const scoped = (p) => [{ $match: { createdAt: within(p) } }, ...(ctx.scope.partners ? [...join, { $match: ownRows(ctx.scope, 'c.') }] : [])];
    const [results, list, prior] = await Promise.all([
      VerificationLog.aggregate([...scoped(ctx.period), { $group: { _id: '$result', n: { $sum: 1 } } }]),
      VerificationLog.aggregate([...scoped(ctx.period), { $match: { certificate: { $ne: null } } }, { $group: { _id: '$certificate', checks: { $sum: 1 }, last: { $max: '$createdAt' } } }, { $sort: { checks: -1, _id: 1 } }]),
      VerificationLog.aggregate([...scoped(ctx.period.previous), { $count: 'n' }]),
    ]);
    const n = (r) => results.find((x) => x._id === r)?.n ?? 0;
    const docs = new Map((await Certificate.find({ _id: { $in: list.slice(0, 200).map((r) => r._id) } }).select('certificateId studentName courseName status revokedReason').lean()).map((c) => [key(c._id), c]));
    const rows = list.map((r) => { const c = docs.get(key(r._id)); return { id: c?.certificateId ?? null, student: c?.studentName ?? null, course: c?.courseName ?? null, checks: r.checks, last: r.last, status: c ? capital(c.status) : null, why: !c ? null : c.status === 'revoked' ? `Revoked${c.revokedReason ? `: ${c.revokedReason}` : ' by staff'}` : 'Issued and not revoked.' }; });
    const all = results.reduce((s, r) => s + r.n, 0); const invalid = n('invalid');
    return {
      value: all, before: prior[0]?.n ?? 0, meaning: 'times a certificate was looked up',
      formulas: [sumLine('Certificate checks', [['found valid', n('valid')], ['found revoked', n('revoked')], ...(ctx.scope.partners ? [] : [['not found', invalid]])])],
      sentence: all ? `${plural(all, 'check')}: ${number(n('valid'))} valid, ${number(n('revoked'))} revoked${ctx.scope.partners ? '' : `, ${number(invalid)} for a number that does not exist`}.` : null,
      zero: async () => 'Nobody looked up a certificate in these dates.',
      top: top(rows.filter((r) => r.id), 'id', 'checks'),
      tables: [{ title: 'Most looked-up certificates', columns: [col('id', 'Certificate', 'text', 'The number printed on the certificate.', 24), col('student', 'Student', 'text', 'The name printed on it.', 26), col('course', 'Course', 'text', 'The course printed on it.', 30), col('checks', 'Checks', 'number', 'How often it was looked up in the dates.'), col('last', 'Last check', 'datetime', 'The most recent look-up in the dates.'), col('status', 'Status', 'status', 'Valid or Revoked, as it is when the report is made.'), col('why', 'Why this status', 'text', 'What makes it valid or revoked.', 34)], rows }],
    };
  },
  about: { why: 'Checks show that employers trust and use the certificates; checks of unknown numbers can point at forgeries.', how: 'Every look-up on the public Verify page is counted. Who looked is not kept.', elsewhere: 'Certificates > Verifications lists the same look-ups.' },
};

const MONEY_COLUMNS = (label, note) => [col('currency', 'Currency', 'text', 'The currency of the order.'), col('amount', `${label} (own currency)`, 'amount', note), col('rate', 'Rate used', 'number', 'Rupees for one unit of the currency. Rupee orders use 1. "—" means no rate is set.'), col('inr', `${label} (₹)`, 'money', 'The amount in rupees. "—" when there is no rate.'), col('note', 'Note', 'text', 'Why an amount is left out of the total.', 30)];
const priced = (currency, minor) => (currency === 'INR' ? { currency, amount: minor, rate: 1, inr: minor, note: null } : { currency, amount: minor, rate: null, inr: null, note: `No ${currency} to INR rate is kept, so it is not in the total` });
const subtotals = (rows) => { const m = new Map(); for (const r of rows) { const s = m.get(r.currency) ?? { currency: r.currency, orders: 0, amount: 0, inr: r.rate ? 0 : null }; s.orders += 1; s.amount += r.amount; if (r.rate) s.inr += r.inr; m.set(r.currency, s); } return [...m.values()]; };
const subtotalTable = (rows) => ({ title: 'Subtotals by currency', columns: [col('currency', 'Currency', 'text', 'The currency of the orders.'), col('orders', 'Orders', 'number', 'How many orders.'), col('amount', 'Amount (own currency)', 'amount', 'Their sum in that currency.'), col('inr', 'Amount (₹)', 'money', 'Their sum in rupees. "—" when there is no rate.')], rows: subtotals(rows) });
const orderPeople = (ctx) => (ctx.scope.picks.size ? ' Orders belong to the partner, so they cover the whole partner even where only some people were chosen.' : '');
const PURPOSE = { student_upload: 'Student upload', partner_registration: 'Partner registration' };

const payments = {
  key: 'payments', group: 'money', label: 'Payments', permission: 'payments.view', money: true, source: 'Payments screen, by the date paid', rowIs: 'One paid order',
  description: 'Money paid on orders, less refunds, order by order.', chosenDescription: 'Money their orders brought in, less refunds.',
  async run(ctx) {
    const match = (p) => ({ $and: [ownRecords(ctx.scope), { status: { $in: PAID_STATUSES }, paidAt: within(p) }] });
    const [list, prior] = await Promise.all([Payment.find(match(ctx.period)).select('orderRef purpose partner currency amount refundedAmount paidAt').sort({ paidAt: -1, _id: 1 }).lean(), Payment.find(match(ctx.period.previous)).select('currency amount refundedAmount').lean()]);
    const partners = await names(Partner, list.map((p) => p.partner), 'organizationName');
    const rows = list.map((p) => ({ order: p.orderRef, partner: partners.get(key(p.partner)) ?? 'Deleted partner', purpose: PURPOSE[p.purpose], paid: p.paidAt, received: p.currency === 'INR' ? p.amount : null, refunded: p.currency === 'INR' ? p.refundedAmount : null, ...priced(p.currency, p.amount - p.refundedAmount) }));
    const inr = rows.filter((r) => r.rate); const out = rows.length - inr.length;
    const got = total(inr, 'received'); const back = total(inr, 'refunded');
    return {
      value: got - back, money: true, before: prior.filter((p) => p.currency === 'INR').reduce((s, p) => s + p.amount - p.refundedAmount, 0) / 100, compare: (got - back) / 100,
      meaning: `paid on ${plural(inr.length, 'order')}, refunds taken off`, unknown: !inr.length && out > 0,
      formulas: [lessLine('Payments', [`paid on ${plural(inr.length, 'order')}`, got], ['refunded', back], rupees)],
      counted: `Counts ${plural(inr.length, 'paid order')}. ${out ? `Leaves out ${plural(out, 'order')} in a currency with no rate.` : 'None left out.'}`,
      sentence: rows.length ? `${rupees(got - back)} from ${plural(inr.length, 'order')}${back ? `, after ${rupees(back)} refunded` : ''}.${out ? ` ${plural(out, 'order')} in another currency not included.` : ''}` : null,
      zero: () => zeroReason(Payment, 'paidAt', { $and: [ownRecords(ctx.scope), { status: { $in: PAID_STATUSES } }] }, { ...ctx, things: 'paid orders' }),
      top: [...inr].sort((a, b) => b.inr - a.inr).slice(0, 3).map((r) => `${r.partner}: ${rupees(r.inr)}`), extra: orderPeople(ctx),
      tables: [{ title: 'Paid orders', columns: [col('order', 'Order', 'text', 'The order reference.', 20), ...(ctx.scope.many ? [col('partner', 'Partner', 'text', 'Who placed the order.', 30)] : []), col('purpose', 'For', 'text', 'Student upload: fees for enrolled students. Partner registration: the joining fee.', 20), col('paid', 'Paid', 'datetime', 'When the payment arrived.'), ...MONEY_COLUMNS('Net', 'What was paid less what was refunded, in the order\'s currency.')], rows }, ...(rows.length ? [subtotalTable(rows)] : [])],
    };
  },
  about: { why: 'It is the money that arrived, not money that was asked for.', how: 'Orders paid in the dates are added up and every refund made on them so far is taken off.', elsewhere: 'Reports > Revenue by month uses the same rule for the same dates.' },
};

const WHY = { pending: 'The order was made and nobody has started paying.', initiated: 'Checkout was opened but no payment arrived.', failed: 'The last payment attempt did not go through.' };
const paymentsDue = {
  key: 'payments-due', group: 'money', label: 'Payments waiting', permission: 'payments.view', money: true, source: 'Payments screen, unpaid orders', rowIs: 'One unpaid order',
  description: 'Orders still unpaid, and how long they have waited.', chosenDescription: 'Their orders still unpaid, and how long they have waited.',
  async run(ctx) {
    const list = await Payment.find({ $and: [ownRecords(ctx.scope), { status: { $in: OPEN_STATUSES }, createdAt: { $lt: ctx.period.to } }] }).select('orderRef purpose partner currency amount status createdAt').sort({ createdAt: 1, _id: 1 }).lean();
    const partners = await names(Partner, list.map((p) => p.partner), 'organizationName');
    const rows = list.map((p) => ({ order: p.orderRef, partner: partners.get(key(p.partner)) ?? 'Deleted partner', purpose: PURPOSE[p.purpose], status: { pending: 'Not started', initiated: 'Started', failed: 'Failed' }[p.status], why: WHY[p.status], created: p.createdAt, days: Math.floor((ctx.period.to - p.createdAt) / 86_400_000), waited: duration(ctx.period.to - p.createdAt), ...priced(p.currency, p.amount) }));
    const inr = rows.filter((r) => r.rate); const out = rows.length - inr.length; const due = total(inr, 'inr');
    const by = (s) => total(inr.filter((r) => r.status === s), 'inr');
    return {
      value: due, money: true, before: null, unknown: !inr.length && out > 0, meaning: `not yet paid on ${plural(inr.length, 'order')}`, bad: 'up',
      formulas: [sumLine('Payments waiting', [['not started', by('Not started')], ['started but not finished', by('Started')], ['failed', by('Failed')]], rupees)],
      counted: `Counts ${plural(inr.length, 'unpaid order')} made before the end of the dates. ${out ? `Leaves out ${plural(out, 'order')} in a currency with no rate.` : 'None left out.'}`,
      sentence: rows.length ? `${rupees(due)} is waiting on ${plural(inr.length, 'order')}. The oldest has waited ${rows[0].waited}.` : null,
      zero: async () => ((await Payment.exists(ownRecords(ctx.scope))) ? 'Every order made so far has been paid or cancelled.' : 'No orders have ever been made.'),
      top: rows.slice(0, 3).map((r) => `${r.partner}: ${r.rate ? rupees(r.inr) : r.currency}, ${r.waited}`), extra: orderPeople(ctx),
      tables: [{ title: 'Unpaid orders, oldest first', columns: [col('order', 'Order', 'text', 'The order reference.', 20), ...(ctx.scope.many ? [col('partner', 'Partner', 'text', 'Who has to pay.', 30)] : []), col('purpose', 'For', 'text', 'What the order pays for.', 20), col('status', 'Status', 'status', 'How far the payment got.'), col('why', 'Why this status', 'text', 'What has happened with the payment.', 40), col('created', 'Ordered', 'date', 'The day the order was made.'), col('days', 'Days waiting', 'number', 'Whole days from the order to the end of the dates.'), col('waited', 'Waited', 'text', 'The same wait in words.'), ...MONEY_COLUMNS('Amount', 'What the order asks for.')], rows }, ...(rows.length ? [subtotalTable(rows)] : [])],
    };
  },
  about: { why: 'Students on these orders cannot start until the order is paid.', how: 'Orders made before the end of the dates that are still unpaid when the report is made.', elsewhere: 'Overview shows pending payments with the same statuses, up to this minute.' },
};

const partnersSection = {
  key: 'partners', group: 'partners', label: 'Partner performance', permission: 'partners.view', only: 'platform', source: 'Partners screen, with their enrollments and certificates', rowIs: 'One partner',
  description: 'How each partner is doing: students, certificates and payments.', unavailable: 'Not part of a report about chosen partners: this compares all partners. Use the By partner sheet instead.',
  async run(ctx) {
    const group = (model, match, value = 1) => model.aggregate([{ $match: { partner: { $ne: null }, ...match } }, { $group: { _id: '$partner', n: { $sum: value } } }]).then((l) => new Map(l.map((r) => [key(r._id), r.n])));
    const [list, e, c, r, joinedBefore] = await Promise.all([
      Partner.find({ createdAt: { $lt: ctx.period.to } }).select('organizationName status statusReason createdAt').lean(),
      group(Enrollment, { createdAt: within(ctx.period) }), group(Certificate, { issueDate: within(ctx.period) }),
      ctx.can('payments.view') ? group(Payment, { currency: 'INR', status: { $in: PAID_STATUSES }, paidAt: within(ctx.period) }, { $subtract: ['$amount', '$refundedAmount'] }) : new Map(),
      Partner.countDocuments({ createdAt: within(ctx.period) }),
    ]);
    const WHYP = { active: 'Approved and able to upload students.', pending: 'Waiting for staff to review the application.', rejected: 'The application was not approved.', inactive: 'Turned off by staff.' };
    const rows = list.map((p) => ({ partner: p.organizationName, status: capital(p.status), why: p.statusReason || WHYP[p.status], enrollments: e.get(key(p._id)) ?? 0, certificates: c.get(key(p._id)) ?? 0, revenue: r.get(key(p._id)) ?? 0 })).sort((a, b) => b.enrollments - a.enrollments || b.certificates - a.certificates || a.partner.localeCompare(b.partner));
    const by = (s) => rows.filter((x) => x.status === s).length; const busy = rows.filter((x) => x.enrollments).length;
    return {
      value: by('Active'), before: null, meaning: `active partners, ${number(busy)} enrolled someone`,
      formulas: [`Active partners = all partners (${number(rows.length)}) − waiting, rejected or turned off (${number(rows.length - by('Active'))}) = ${number(by('Active'))}`, rateLine('Partners who enrolled someone', ['partners with an enrollment in the dates', busy], ['all partners', rows.length])],
      sentence: rows.length ? `${plural(by('Active'), 'active partner')}; ${number(busy)} enrolled students and ${number(joinedBefore)} joined in these dates.` : null,
      zero: async () => (rows.length ? 'Partners exist, but none is active.' : 'No partner had registered by the end of these dates.'), top: top(rows, 'partner', 'enrollments'),
      tables: [{ title: 'By partner', columns: [col('partner', 'Partner', 'text', 'The partner\'s organization name.', 34), col('status', 'Status', 'status', 'Active, Pending, Rejected or Inactive, as it is when the report is made.'), col('why', 'Why this status', 'text', 'What makes the partner active or not.', 38), col('enrollments', 'Enrollments', 'number', 'Students they enrolled in the dates.'), col('certificates', 'Certificates', 'number', 'Certificates their students got in the dates.'), ...(ctx.can('payments.view') ? [col('revenue', 'Paid (₹)', 'money', 'Paid rupee orders in the dates, less refunds.')] : [])], rows }],
    };
  },
  about: { why: 'A partner who stops enrolling students is worth a call this week.', how: 'Partners registered before the end of the dates, each with what their students did in the dates.', elsewhere: 'Reports > Partner performance uses the same counts but leaves out cancelled enrollments.' },
};

const leads = {
  key: 'leads', group: 'partners', label: 'New leads', permission: 'leads.view', only: 'platform', source: 'CRM / Leads screen', rowIs: 'One lead source',
  description: 'How many enquiries came in, from where, and how many became customers.', unavailable: 'Not part of a report about chosen partners: a lead is not linked to a partner.',
  async run(ctx) {
    const match = (p) => ({ deletedAt: null, createdAt: within(p) });
    const [list, before] = await Promise.all([Lead.aggregate([{ $match: match(ctx.period) }, { $group: { _id: '$source', leads: { $sum: 1 }, fresh: sumIf('status', 'new'), converted: sumIf('status', 'converted'), lost: { $sum: { $cond: [{ $in: ['$status', ['not_interested', 'closed']] }, 1, 0] } } } }, { $sort: { leads: -1, _id: 1 } }]), Lead.countDocuments(match(ctx.period.previous))]);
    const rows = list.map((r) => ({ source: r._id, leads: r.leads, fresh: r.fresh, working: r.leads - r.fresh - r.converted - r.lost, converted: r.converted, lost: r.lost, rate: ratio(r.converted, r.leads) }));
    const n = Object.fromEntries(['leads', 'fresh', 'working', 'converted', 'lost'].map((k) => [k, total(rows, k)]));
    return {
      value: n.leads, before, meaning: n.fresh ? `enquiries, ${number(n.fresh)} not contacted yet` : 'enquiries received',
      formulas: [sumLine('New leads', [['not contacted yet', n.fresh], ['being worked on', n.working], ['converted', n.converted], ['closed without a sale', n.lost]]), rateLine('Conversion rate', ['leads converted', n.converted], ['new leads', n.leads])],
      sentence: n.leads ? `${plural(n.leads, 'new lead')}: ${number(n.converted)} converted and ${number(n.fresh)} still waiting for a first contact.` : null,
      zero: () => zeroReason(Lead, 'createdAt', { deletedAt: null }, { ...ctx, things: 'leads' }), top: top(rows, 'source', 'leads'),
      tables: [{ title: 'By source', columns: [col('source', 'Source', 'text', 'The form or page the enquiry came from.', 30), col('leads', 'Leads', 'number', 'Enquiries received in the dates.'), col('fresh', 'Not contacted', 'number', 'Status New: nobody has replied yet.'), col('working', 'Being worked on', 'number', 'Contacted, interested or waiting for a follow-up.'), col('converted', 'Converted', 'number', 'Became a customer or partner.'), col('lost', 'Closed', 'number', 'Not interested, or closed by staff.'), col('rate', 'Conversion', 'percent', 'Converted divided by leads.')], rows }],
    };
  },
  about: { why: 'Leads nobody has contacted go cold within days.', how: 'Enquiries received in the dates, with the status they have now. Deleted leads are left out.', elsewhere: 'Reports > Lead conversion uses the same rule.' },
};

const uploads = {
  key: 'uploads', group: 'activity', label: 'Student uploads', permission: 'partners.view', source: 'Excel uploads on each partner\'s Upload History', rowIs: 'One Excel file',
  description: 'Excel files of students that were imported, and rows that failed.', chosenDescription: 'Excel files of students they imported, and rows that failed.',
  async run(ctx) {
    const match = (p) => ({ $and: [ownRecords(ctx.scope), { status: 'confirmed', confirmedAt: within(p) }] });
    const [list, before] = await Promise.all([ExcelUpload.find(match(ctx.period)).select('partner uploadedBy originalName totalRows importedRows invalidRows confirmedAt').sort({ confirmedAt: -1, _id: 1 }).lean(), ExcelUpload.countDocuments(match(ctx.period.previous))]);
    const [partners, people] = await Promise.all([names(Partner, list.map((u) => u.partner), 'organizationName'), names(User, list.map((u) => u.uploadedBy), 'name')]);
    const rows = list.map((u) => ({ file: u.originalName, partner: partners.get(key(u.partner)) ?? 'Deleted partner', by: people.get(key(u.uploadedBy)) ?? 'Deleted member', at: u.confirmedAt, rows: u.totalRows ?? null, imported: u.importedRows, invalid: u.invalidRows ?? null }));
    const imported = total(rows, 'imported'); const bad = rows.reduce((s, r) => s + (r.invalid ?? 0), 0);
    return {
      value: rows.length, before, meaning: rows.length ? `files imported, ${plural(imported, 'row')} in them` : 'files imported',
      formulas: [sumLine('Files imported', [['files with every row right', rows.filter((r) => !r.invalid).length], ['files with some rows skipped', rows.filter((r) => r.invalid).length]]), sumLine('Rows read', [['rows imported', imported], ['rows with a problem', bad]])],
      sentence: rows.length ? `${plural(rows.length, 'file')} imported ${plural(imported, 'row')}; ${number(bad)} had a problem and were skipped.` : null,
      zero: () => zeroReason(ExcelUpload, 'confirmedAt', { $and: [ownRecords(ctx.scope), { status: 'confirmed' }] }, { ...ctx, things: 'uploads' }), top: top([...rows].sort((a, b) => b.imported - a.imported), 'file', 'imported'), extra: ctx.scope.picks.size ? ' A file belongs to the partner, so it counts the whole file.' : '',
      tables: [{ title: 'Files', columns: [col('file', 'File', 'text', 'The name of the Excel file.', 34), ...(ctx.scope.many ? [col('partner', 'Partner', 'text', 'Whose students are in it.', 30)] : []), col('by', 'Uploaded by', 'text', 'Who uploaded it. A deleted person keeps their name.', 24), col('at', 'Imported', 'datetime', 'When the import was confirmed.'), col('rows', 'Rows', 'number', 'Rows found in the file.'), col('imported', 'Imported', 'number', 'Rows that became enrollments.'), col('invalid', 'Skipped', 'number', 'Rows with a missing or wrong value.')], rows }],
    };
  },
  about: { why: 'Many skipped rows mean a partner needs help with the template.', how: 'Files confirmed in the dates. Files only previewed, and never confirmed, are not counted.', elsewhere: 'Upload History lists the same files.' },
};

const signIns = {
  key: 'sign-ins', group: 'activity', label: 'Sign-ins', superOnly: true, source: 'The sign-in log behind each person\'s Security page', rowIs: 'One kind of account',
  description: 'How many times people signed in, and how many people that is.', chosenDescription: 'How many times their people signed in, and how many people that is.',
  async run(ctx) {
    const who = ctx.scope.partners ? { user: { $in: await ctx.scope.userIds() } } : {};
    const [list, prior] = await Promise.all([
      LoginHistory.aggregate([{ $match: { ...who, createdAt: within(ctx.period) } }, { $group: { _id: '$user', ok: sumIf('success', true), failed: sumIf('success', false) } }]),
      LoginHistory.countDocuments({ ...who, success: true, createdAt: within(ctx.period.previous) }),
    ]);
    const roles = await names(User, list.map((r) => r._id).filter(Boolean), 'role');
    const LABEL = { super_admin: 'Super admins', admin: 'Staff', partner: 'Partners', student: 'Students' };
    const groups = new Map();
    for (const r of list) { const k = LABEL[roles.get(key(r._id))] ?? 'Unknown email'; const g = groups.get(k) ?? { kind: k, logins: 0, people: 0, failed: 0 }; g.logins += r.ok; g.failed += r.failed; if (r.ok) g.people += 1; groups.set(k, g); }
    const rows = [...groups.values()].sort((a, b) => b.logins - a.logins); const n = total(rows, 'logins'); const people = total(rows, 'people'); const failed = total(rows, 'failed');
    const kept = ctx.period.previous.from < new Date(ctx.madeAt - 180 * 86_400_000);
    return {
      value: n, before: kept ? null : prior, meaning: `successful sign-ins by ${plural(people, 'person', 'people')}`,
      formulas: [sumLine('Sign-ins', rows.length ? rows.map((r) => [`by ${r.kind.toLowerCase()}`, r.logins]) : [['by anyone', 0]]), rateLine('Failed share', ['failed attempts', failed], ['all attempts', n + failed])],
      sentence: n || failed ? `${plural(n, 'sign-in')} by ${plural(people, 'person', 'people')}, and ${plural(failed, 'failed attempt')}.` : null,
      zero: async () => 'Nobody signed in during these dates.', top: top(rows, 'kind', 'logins'),
      tables: [{ title: 'By kind of account', columns: [col('kind', 'Account', 'text', 'The kind of account. Unknown email: an address with no account.', 26), col('logins', 'Sign-ins', 'number', 'Times someone signed in.'), col('people', 'People', 'number', 'Different people who signed in at least once.'), col('failed', 'Failed attempts', 'number', 'Wrong password, blocked or turned-off account.')], rows }],
    };
  },
  about: { why: 'It shows who uses the product, and a jump in failed attempts can be an attack.', how: 'Every sign-in in the dates is counted. The log is kept for 180 days. No IP address or device is shown.', elsewhere: 'Each person\'s own Security page lists their sign-ins.' },
};

export const SECTIONS = [students, enrollments, exams, certificates, verifications, payments, paymentsDue, partnersSection, leads, uploads, signIns];
export const SHEETS = [
  { key: 'by-partner', label: 'By partner', description: 'One row per chosen partner: people, activity, certificates and payments.', source: 'Partners, students and sign-ins', rowIs: 'One partner', permission: 'partners.view', platformOnly: true },
  { key: 'by-person', label: 'By person', description: 'One row per person: courses, last activity and when they joined.', source: 'Students, enrollments and sign-ins', rowIs: 'One person', personal: true, permission: 'students.view' },
];
export const GROUPS = [['learning', 'Learning'], ['certificates', 'Certificates'], ['money', 'Payments'], ['partners', 'Partners and leads'], ['activity', 'Activity']];
export const EXCLUDED = [
  'Passwords, password links, sign-in tokens and sessions', 'Lead messages and staff notes (written in private)', 'Phone numbers, addresses and GST numbers', 'Payment gateway references',
  'Exam questions and individual answers', 'IP addresses and raw browser details', 'The text of emails sent', 'The audit log (it holds before-and-after copies of records)',
];

/** Runs one section and adds the parts every section shares. */
export async function runSection(def, ctx) {
  const r = await def.run(ctx);
  const empty = !r.value && !r.unknown;
  const money = (v) => (r.money ? rupees(v) : number(v));
  const compared = r.unknown ? { delta: null, deltaNote: 'No change shown: the figure is unknown.' } : change(r.compare ?? r.value, r.before, ctx.period.versus);
  const sentence = r.sentence && !(empty && !r.tables.some((t) => t?.rows.length)) ? r.sentence : await r.zero();
  const limit = ctx.rowLimits?.[def.key] ?? 25;
  const tables = r.tables.filter(Boolean).map((t) => ({ ...t, total: t.rows.length, rows: t.rows.slice(0, limit).map(({ _id, ...row }) => row) }));
  const lines = [
    ['What it shows', `${def.label}: ${r.meaning}, ${ctx.period.label}.${scopeNote(ctx)}${r.extra ?? ''}`], ['Why it matters', def.about.why], ['Where the data comes from', def.source],
    ['How it is worked out', def.about.how], ['With this report\'s numbers', r.formulas.join('\n')], ...(r.counted ? [['Counted and left out', r.counted]] : []),
    ['Change', compared.deltaNote], ['Same number elsewhere in the app', def.about.elsewhere], ['What "—" means', DASH],
  ];
  return {
    key: def.key, label: def.label, group: def.group, money: Boolean(def.money), value: r.unknown ? null : r.value, figure: r.unknown ? '—' : money(r.value), meaning: r.meaning, sentence, empty, ...compared, bad: r.bad ?? 'down', formulas: r.formulas, tables, lines,
    panel: [['What it is', `${r.meaning.charAt(0).toUpperCase()}${r.meaning.slice(1)}.`], ['Why it matters', def.about.why], ['Where the data comes from', def.source], ['How it is worked out', def.about.how], ['With the numbers', r.formulas.join('\n')], ['Compared with', compared.deltaNote],
      ['Dates', `${ctx.period.label}. Made ${ctx.madeLabel}.`], ['Behind it', r.top.length ? r.top.join('; ') : sentence], ['Colour', compared.delta && compared.delta.dir !== 'same' ? `A rise is ${r.bad === 'up' ? 'red' : 'green'} and a fall is ${r.bad === 'up' ? 'green' : 'red'}.` : 'No colour, because no change is shown.']],
  };
}
