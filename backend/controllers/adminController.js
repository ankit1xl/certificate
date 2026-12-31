import Setting from '../models/Setting.js';
import User from '../models/User.js';
import env from '../config/env.js';
import { paymentConfig } from '../config/payment.js';
import { createStaff, updateStaff } from '../services/accountService.js';
import { emailConfigured } from '../services/emailService.js';
import { buildSheet, XLSX_TYPE } from '../services/excelService.js';
import { overview, runReport } from '../services/reportService.js';
import { queryAll, querySource } from '../services/tables/index.js';
import { validate } from '../middleware/validationMiddleware.js';
import { audit, reqCtx } from '../utils/audit.js';
import { ADMIN_ROLES } from '../utils/constants.js';
import { created, ok, paged, sendFile } from '../utils/http.js';
import { tableQuery } from '../utils/query.js';
import { toMajor } from '../utils/money.js';
import { admin as v } from '../validators/index.js';

export const dashboard = async (_req, res) => ok(res, await overview());
export const report = async (req, res) => {
  const { format, ...range } = req.valid.query;
  const data = await runReport(String(req.params.key), range);
  if (format === 'json') return ok(res, data);
  const columns = data.columns.map((c) => ({ label: c.type === 'money' ? `${c.label} (INR)` : c.type === 'percent' ? `${c.label} (%)` : c.label, value: (r) => (c.type === 'money' ? toMajor(r[c.key]) : r[c.key]) }));
  return sendFile(res, { buffer: buildSheet(columns, data.rows, { format, sheetName: data.title.slice(0, 31) }), filename: `${data.key}.${format}`, type: format === 'csv' ? 'text/csv; charset=utf-8' : XLSX_TYPE });
};

export const publicSettings = async (_req, res) => {
  const { organizationName, supportEmail, supportPhone, allowStudentRegistration, logoKey } = await Setting.current();
  ok(res, { organizationName, supportEmail, supportPhone, allowStudentRegistration, hasLogo: Boolean(logoKey), maxUploadMb: env.MAX_UPLOAD_MB });
};
export const settings = async (_req, res) => {
  const { logoKey, ...rest } = (await Setting.current()).toObject();
  ok(res, { ...rest, hasLogo: Boolean(logoKey), integrations: { razorpay: paymentConfig.enabled, razorpayWebhook: Boolean(paymentConfig.webhookSecret), email: emailConfigured } });
};
export const updateSettings = async (req, res) => {
  const doc = await Setting.current();
  const before = doc.toObject();
  doc.set(req.valid.body);
  await doc.save();
  await audit(reqCtx(req), 'settings.updated', 'Setting', 'main', { before, after: doc.toObject() });
  ok(res, null, 'Settings saved');
};

// Returns everyone unless a page is asked for.
export const staff = [validate(v.wholeList), async (req, res) => paged(res, await (req.valid.query.limit ? querySource : queryAll)('admin-staff', req, tableQuery(req.valid.query)))];
export const assignees = async (_req, res) => ok(res, await User.find({ role: { $in: ADMIN_ROLES }, isActive: true }).select('name').sort({ name: 1 }).lean());
export const addStaff = async (req, res) => created(res, (await createStaff(req.valid.body, reqCtx(req))).toPublic(), 'Staff member added. An email with a password link was queued.');
export const editStaff = async (req, res) => ok(res, (await updateStaff(req.valid.params.id, req.valid.body, reqCtx(req))).toPublic(), 'Staff member saved');
export const auditLogs = async (req, res) => paged(res, await querySource('admin-audit', req, tableQuery(req.valid.query)));
