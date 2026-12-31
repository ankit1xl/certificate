import Certificate from '../models/Certificate.js';
import Course from '../models/Course.js';
import Enrollment from '../models/Enrollment.js';
import Lead from '../models/Lead.js';
import Partner from '../models/Partner.js';
import Payment from '../models/Payment.js';
import Student from '../models/Student.js';
import { dateRange } from '../utils/query.js';
import { notFound } from '../utils/AppError.js';
import { OPEN_STATUSES, PAID_STATUSES } from './paymentService.js';

const TZ = 'Asia/Kolkata';
const month = (field) => ({ $dateToString: { format: '%Y-%m', date: `$${field}`, timezone: TZ } });
const net = { $subtract: ['$amount', '$refundedAmount'] };
const within = (field, range) => (range ? { [field]: range } : {});
const nameLookup = (from, field = '_id') => [
  { $lookup: { from, localField: field, foreignField: '_id', as: 'ref' } }, { $unwind: { path: '$ref', preserveNullAndEmptyArrays: true } },
];
const monthly = (model, field, match, value = 1) => model.aggregate([{ $match: match }, { $group: { _id: month(field), value: { $sum: value } } }]);
const toMap = (list) => new Map(list.map((r) => [r._id, r.value]));

const monthOf = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' }).format(date).slice(0, 7);
function lastMonths(count) {
  const [y, m] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' }).format(new Date()).split('-').map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(y, m - count + i, 1)).toISOString().slice(0, 7));
}
async function growth(months) {
  const since = new Date(`${months[0]}-01T00:00:00+05:30`);
  const [s, c, r, l] = await Promise.all([
    monthly(Student, 'createdAt', { createdAt: { $gte: since }, deletedAt: null }),
    monthly(Certificate, 'issueDate', { issueDate: { $gte: since } }),
    monthly(Payment, 'paidAt', { paidAt: { $gte: since }, status: { $in: PAID_STATUSES } }, net),
    monthly(Lead, 'createdAt', { createdAt: { $gte: since }, deletedAt: null }),
  ]);
  const maps = [s, c, r, l].map(toMap);
  return months.map((m) => ({ month: m, students: maps[0].get(m) ?? 0, certificates: maps[1].get(m) ?? 0, revenue: maps[2].get(m) ?? 0, leads: maps[3].get(m) ?? 0 }));
}

export async function overview() {
  const months = lastMonths(12);
  const monthStart = new Date(`${months.at(-1)}-01T00:00:00+05:30`);
  const [students, partners, pendingPartners, courses, certificates, certificatesThisMonth, paid, due, leads, converted, byType, byStatus, series] = await Promise.all([
    Student.countDocuments({ deletedAt: null }), Partner.countDocuments({ status: 'active' }), Partner.countDocuments({ status: 'pending' }),
    Course.countDocuments({ isPublished: true, archivedAt: null }), Certificate.countDocuments(), Certificate.countDocuments({ issueDate: { $gte: monthStart } }),
    Payment.aggregate([{ $match: { status: { $in: PAID_STATUSES } } }, { $group: { _id: null, value: { $sum: net } } }]),
    Payment.aggregate([{ $match: { status: { $in: OPEN_STATUSES } } }, { $group: { _id: null, value: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    Lead.countDocuments({ deletedAt: null }), Lead.countDocuments({ deletedAt: null, status: 'converted' }),
    Certificate.aggregate([{ $group: { _id: '$type', value: { $sum: 1 } } }]),
    Lead.aggregate([{ $match: { deletedAt: null } }, { $group: { _id: '$status', value: { $sum: 1 } } }]),
    growth(months),
  ]);
  return {
    totals: {
      students, partners, pendingPartners, courses, certificates, certificatesThisMonth, revenue: paid[0]?.value ?? 0,
      pendingPayments: due[0]?.count ?? 0, pendingAmount: due[0]?.value ?? 0, leads, conversionRate: leads ? Math.round((converted / leads) * 1000) / 10 : 0,
    },
    certificatesByType: byType, leadsByStatus: byStatus, series,
  };
}

const col = (key, label, type = 'text') => ({ key, label, type });
const REPORTS = {
  'certificates-by-type': {
    title: 'Certificates by type', columns: [col('type', 'Type'), col('issued', 'Issued', 'number'), col('revoked', 'Revoked', 'number')],
    run: (range) => Certificate.aggregate([
      { $match: within('issueDate', range) },
      { $group: { _id: '$type', issued: { $sum: 1 }, revoked: { $sum: { $cond: [{ $eq: ['$status', 'revoked'] }, 1, 0] } } } },
      { $sort: { issued: -1 } }, { $project: { _id: 0, type: '$_id', issued: 1, revoked: 1 } },
    ]),
  },
  'certificates-by-course': {
    title: 'Certificates by course', columns: [col('course', 'Course'), col('attendance', 'Attendance', 'number'), col('completion', 'Completion', 'number'), col('expert', 'Expert', 'number'), col('total', 'Total', 'number')],
    run: (range) => Certificate.aggregate([
      { $match: within('issueDate', range) },
      { $group: { _id: '$course', total: { $sum: 1 }, ...Object.fromEntries(['attendance', 'completion', 'expert'].map((t) => [t, { $sum: { $cond: [{ $eq: ['$type', t] }, 1, 0] } }])) } },
      ...nameLookup('courses'), { $sort: { total: -1 } }, { $project: { _id: 0, course: '$ref.title', attendance: 1, completion: 1, expert: 1, total: 1 } },
    ]),
  },
  enrollments: {
    title: 'Student enrollment', columns: [col('course', 'Course'), col('total', 'Enrolled', 'number'), col('active', 'In progress', 'number'), col('completed', 'Completed', 'number'), col('awaitingPayment', 'Awaiting payment', 'number')],
    run: (range) => Enrollment.aggregate([
      { $match: { status: { $ne: 'cancelled' }, ...within('createdAt', range) } },
      { $group: { _id: '$course', total: { $sum: 1 }, ...Object.fromEntries([['active', 'active'], ['completed', 'completed'], ['awaitingPayment', 'pending_payment']].map(([k, s]) => [k, { $sum: { $cond: [{ $eq: ['$status', s] }, 1, 0] } }])) } },
      ...nameLookup('courses'), { $sort: { total: -1 } }, { $project: { _id: 0, course: '$ref.title', total: 1, active: 1, completed: 1, awaitingPayment: 1 } },
    ]),
  },
  partners: {
    title: 'Partner performance', columns: [col('partner', 'Partner'), col('enrollments', 'Enrollments', 'number'), col('certificates', 'Certificates', 'number'), col('revenue', 'Revenue', 'money')],
    run: async (range) => {
      const by = (model, match, value = 1) => model.aggregate([{ $match: { partner: { $ne: null }, ...match } }, { $group: { _id: '$partner', value: { $sum: value } } }]).then((l) => new Map(l.map((r) => [String(r._id), r.value])));
      const [partners, e, c, r] = await Promise.all([
        Partner.find({ status: { $in: ['active', 'inactive'] } }).select('organizationName').lean(),
        by(Enrollment, { status: { $ne: 'cancelled' }, ...within('createdAt', range) }), by(Certificate, within('issueDate', range)),
        by(Payment, { status: { $in: PAID_STATUSES }, ...within('paidAt', range) }, net),
      ]);
      return partners.map((p) => ({ partner: p.organizationName, enrollments: e.get(String(p._id)) ?? 0, certificates: c.get(String(p._id)) ?? 0, revenue: r.get(String(p._id)) ?? 0 })).sort((a, b) => b.revenue - a.revenue);
    },
  },
  revenue: {
    title: 'Revenue by month', columns: [col('month', 'Month'), col('orders', 'Paid orders', 'number'), col('gross', 'Received', 'money'), col('refunded', 'Refunded', 'money'), col('net', 'Net', 'money')],
    run: (range) => Payment.aggregate([
      { $match: { status: { $in: PAID_STATUSES }, ...within('paidAt', range) } },
      { $group: { _id: month('paidAt'), orders: { $sum: 1 }, gross: { $sum: '$amount' }, refunded: { $sum: '$refundedAmount' }, net: { $sum: net } } },
      { $sort: { _id: 1 } }, { $project: { _id: 0, month: '$_id', orders: 1, gross: 1, refunded: 1, net: 1 } },
    ]),
  },
  payments: {
    title: 'Payments by status', columns: [col('status', 'Status'), col('orders', 'Orders', 'number'), col('amount', 'Amount', 'money')],
    run: (range) => Payment.aggregate([
      { $match: within('createdAt', range) }, { $group: { _id: '$status', orders: { $sum: 1 }, amount: { $sum: '$amount' } } },
      { $sort: { orders: -1 } }, { $project: { _id: 0, status: '$_id', orders: 1, amount: 1 } },
    ]),
  },
  leads: {
    title: 'Lead conversion', columns: [col('source', 'Source'), col('leads', 'Leads', 'number'), col('converted', 'Converted', 'number'), col('rate', 'Conversion', 'percent')],
    run: (range) => Lead.aggregate([
      { $match: { deletedAt: null, ...within('createdAt', range) } },
      { $group: { _id: '$source', leads: { $sum: 1 }, converted: { $sum: { $cond: [{ $eq: ['$status', 'converted'] }, 1, 0] } } } },
      { $sort: { leads: -1 } }, { $project: { _id: 0, source: '$_id', leads: 1, converted: 1, rate: { $round: [{ $multiply: [{ $divide: ['$converted', '$leads'] }, 100] }, 1] } } },
    ]),
  },
  growth: {
    title: 'Monthly growth', columns: [col('month', 'Month'), col('students', 'New students', 'number'), col('certificates', 'Certificates', 'number'), col('revenue', 'Revenue', 'money'), col('leads', 'Leads', 'number')],
    run: async (range) => (await growth(lastMonths(24))).filter((r) => (!range?.$gte || r.month >= monthOf(range.$gte)) && (!range?.$lte || r.month <= monthOf(range.$lte))),
  },
};
export const REPORT_KEYS = Object.keys(REPORTS);
export async function runReport(key, { from, to }) {
  const report = REPORTS[key];
  if (!report) throw notFound('Report');
  return { key, title: report.title, columns: report.columns, rows: await report.run(dateRange(from, to)) };
}
