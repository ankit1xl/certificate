import Certificate from '../models/Certificate.js';
import Course from '../models/Course.js';
import Enrollment from '../models/Enrollment.js';
import ExcelUpload from '../models/ExcelUpload.js';
import Partner from '../models/Partner.js';
import Payment from '../models/Payment.js';
import AuditLog from '../models/AuditLog.js';
import { validate } from '../middleware/validationMiddleware.js';
import * as accounts from '../services/accountService.js';
import { buildSheet, buildTemplate, XLSX_TYPE } from '../services/excelService.js';
import * as imports from '../services/importService.js';
import * as papers from '../services/partnerDocuments.js';
import { OPEN_STATUSES } from '../services/paymentService.js';
import { syncSearch } from '../services/search/index.js';
import { queryAll, querySource } from '../services/tables/index.js';
import AppError, { notFound } from '../utils/AppError.js';
import { audit, reqCtx } from '../utils/audit.js';
import { created, ok, paged, sendFile } from '../utils/http.js';
import { tableQuery } from '../utils/query.js';
import { admin as v } from '../validators/index.js';

export const register = async (req, res) => { await accounts.registerPartner(req.valid.body, req.documents); created(res, null, 'Application received. We will email you after review.'); };

export const documentRules = (_req, res) => ok(res, papers.documentRules());

// ---- partner portal: every query is scoped to req.partner ----
async function summary(partner) {
  const [uploaded, registered, certificates, payments, uploads, registrationFee] = await Promise.all([
    Enrollment.distinct('student', { partner }), Enrollment.distinct('student', { partner, status: { $in: ['active', 'completed'] } }), Certificate.countDocuments({ partner }),
    Payment.find({ partner }).select('orderRef purpose amount refundedAmount currency status createdAt').sort({ createdAt: -1 }).limit(6).lean(),
    ExcelUpload.find({ partner, status: { $ne: 'preview' } }).sort({ createdAt: -1 }).limit(6).lean(),
    Payment.findOne({ partner, purpose: 'partner_registration', status: { $in: OPEN_STATUSES } }).select('amount currency').lean(),
  ]);
  const totals = await Payment.aggregate([{ $match: { partner } }, { $group: { _id: { $cond: [{ $in: ['$status', OPEN_STATUSES] }, 'pending', '$status'] }, count: { $sum: 1 }, amount: { $sum: '$amount' } } }]);
  const pick = (k) => { const t = totals.find((x) => x._id === k); return { count: t?.count ?? 0, amount: t?.amount ?? 0 }; };
  return { totals: { students: uploaded.length, registered: registered.length, certificates, pendingPayments: pick('pending'), completedPayments: pick('successful') }, payments, uploads, registrationFee };
}
export const dashboard = async (req, res) => ok(res, await summary(req.partner._id));
export const profile = (req, res) => ok(res, req.partner);
export const updateProfile = async (req, res) => { req.partner.set(req.valid.body); await req.partner.save(); await syncSearch('partners', req.partner._id); ok(res, req.partner, 'Profile saved'); };
// Returns every open course unless a page is asked for.
export const courses = [validate(v.wholeList), async (req, res) => paged(res, await (req.valid.query.limit ? querySource : queryAll)('partner-courses', req, tableQuery(req.valid.query)))];
export const template = async (req, res) => {
  const list = (await Course.find({ isPublished: true, archivedAt: null }).sort({ title: 1 })).filter((c) => c.isOpenToPartner(req.partner._id));
  sendFile(res, { buffer: buildTemplate(list), filename: 'student-upload-template.xlsx', type: XLSX_TYPE });
};
export const upload = async (req, res) => created(res, await imports.createPreview(req.partner, req.user, req.file));
export const uploads = async (req, res) => paged(res, await querySource('partner-uploads', req, tableQuery(req.valid.query)));
export const uploadDetail = async (req, res) => ok(res, await imports.getUpload(req.partner._id, req.valid.params.id));
export const uploadRows = async (req, res) => paged(res, await querySource('upload-rows', req, tableQuery(req.valid.query, { upload: req.valid.params.id })));
export const confirm = async (req, res) => ok(res, await imports.confirmUpload(req.partner, req.valid.params.id, reqCtx(req)), 'Students imported');
export const discard = async (req, res) => {
  const { deletedCount } = await ExcelUpload.deleteOne({ _id: req.valid.params.id, partner: req.partner._id, status: 'preview' });
  if (!deletedCount) throw new AppError(409, 'Only an unconfirmed upload can be discarded');
  await syncSearch('uploads', req.valid.params.id);
  ok(res, null, 'Upload discarded');
};
export const errorReport = async (req, res) => {
  const { upload: u } = await imports.getUpload(req.partner._id, req.valid.params.id);
  const columns = [['Row', 'rowNumber'], ['Student Name', 'name'], ['Email', 'email'], ['Phone', 'phone'], ['Course', 'course'], ['Certificate Type', 'certificateType']]
    .map(([label, key]) => ({ label, value: (r) => r[key] }));
  const buffer = buildSheet([...columns, { label: 'Problems', value: (r) => r.problems.join('; ') }], u.rows.filter((r) => !r.valid), { sheetName: 'Errors' });
  sendFile(res, { buffer, filename: 'upload-errors.xlsx', type: XLSX_TYPE });
};
export const students = async (req, res) => paged(res, await querySource('partner-students', req, tableQuery(req.valid.query)));

// ---- admin ----
export const allUploads = async (req, res) => paged(res, await querySource('admin-uploads', req, tableQuery(req.valid.query)));
export const list = async (req, res) => paged(res, await querySource('admin-partners', req, tableQuery(req.valid.query)));
export const detail = async (req, res) => {
  const partner = await Partner.findById(req.valid.params.id).lean();
  if (!partner) throw notFound('Partner');
  const [info, activity, enrollments, certificates] = await Promise.all([
    summary(partner._id), AuditLog.find({ $or: [{ actor: partner.user }, { entityType: 'Partner', entityId: String(partner._id) }] }).select('action actorName summary createdAt').sort({ createdAt: -1 }).limit(20).lean(),
    Enrollment.find({ partner: partner._id }).populate('student', 'name email').populate('course', 'title').sort({ createdAt: -1 }).limit(20).lean(),
    Certificate.find({ partner: partner._id }).select('certificateId studentName courseName type status issueDate').sort({ issueDate: -1 }).limit(20).lean(),
  ]);
  ok(res, { partner: { ...partner, countryName: papers.countryName(partner.country) }, documentRules: papers.documentsFor(partner.country), ...info, activity, enrollments, certificates });
};
export const update = async (req, res) => {
  const before = await Partner.findById(req.valid.params.id).lean();
  if (!before) throw notFound('Partner');
  const partner = await Partner.findByIdAndUpdate(before._id, req.valid.body, { returnDocument: 'after', runValidators: true });
  await audit(reqCtx(req), 'partner.updated', 'Partner', before._id, { summary: partner.organizationName, before, after: partner.toObject() });
  await syncSearch('partners', partner._id);
  ok(res, partner, 'Partner saved');
};
const withKeys = async (id) => {
  const partner = await Partner.findById(id).select('+documents.storageKey');
  if (!partner) throw notFound('Partner');
  return partner;
};
export const downloadDocument = async (req, res) => {
  const { id, key } = req.valid.params;
  const partner = await withKeys(id);
  const file = await papers.openDocument(partner, key);
  await audit(reqCtx(req), 'partner.document_opened', 'Partner', id, { summary: `${partner.organizationName}: ${key}` });
  await sendFile(res, file);
};
export const replaceDocument = async (req, res) => {
  const { id, key } = req.valid.params;
  const partner = await withKeys(id);
  await papers.replaceDocument(partner, key, req.file);
  await audit(reqCtx(req), 'partner.document_saved', 'Partner', id, { summary: `${partner.organizationName}: ${key}` });
  created(res, null, 'Document saved');
};
export const setStatus = async (req, res) => ok(res, await accounts.setPartnerStatus(req.valid.params.id, req.valid.body, reqCtx(req)), 'Partner updated');
