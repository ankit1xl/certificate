import { promisify } from 'node:util';
import ZipStream from 'zip-stream';
import AuditLog from '../models/AuditLog.js';
import Certificate from '../models/Certificate.js';
import CertificateTemplate from '../models/CertificateTemplate.js';
import Setting from '../models/Setting.js';
import VerificationLog from '../models/VerificationLog.js';
import { REQUIRED, standard } from '../templates/certificates/elements.js';
import { can } from '../middleware/roleMiddleware.js';
import * as service from '../services/certificateService.js';
import { buildSheet, XLSX_TYPE } from '../services/excelService.js';
import { renderCertificate } from '../services/pdfService.js';
import { readFile, removeFile, saveFile } from '../services/storageService.js';
import { querySource, sourceFilter, sourceFirst } from '../services/tables/index.js';
import AppError, { notFound } from '../utils/AppError.js';
import { audit, reqCtx } from '../utils/audit.js';
import { newCertificateId, randomToken } from '../utils/crypto.js';
import { created, ok, paged, sendBuffer, sendFile } from '../utils/http.js';
import { tableQuery } from '../utils/query.js';

const PDF = 'application/pdf';
const MAX_BULK = 500;

/** Staff see all, students and partners only their own. Others get 404 so IDs are not confirmed. */
function scope(req) {
  if (req.student) return { student: req.student._id };
  if (req.partner) return { partner: req.partner._id };
  if (can(req.user, 'certificates.view')) return {};
  throw new AppError(403, 'You do not have permission to do this', { code: 'FORBIDDEN' });
}
const source = (req) => (req.partner ? 'partner-certificates' : 'admin-certificates');
const load = async (req) => { const c = await Certificate.findOne({ _id: req.valid.params.id, ...scope(req) }); if (!c) throw notFound('Certificate'); return c; };

export const verify = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  ok(res, await service.verifyCertificate(req.valid.params.certificateId, { method: req.valid.query.via, ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) }));
};
export const list = async (req, res) => paged(res, await querySource(source(req), req, tableQuery(req.valid.query)));
export const detail = async (req, res) => {
  const cert = await load(req);
  const data = service.withSharing(cert.toObject({ transform: (_d, r) => { delete r.fileKey; return r; } }));
  if (req.student || req.partner) return ok(res, { certificate: data });
  const [history, verifications] = await Promise.all([
    AuditLog.find({ entityType: 'Certificate', entityId: String(cert._id) }).sort({ createdAt: -1 }).lean(),
    VerificationLog.find({ certificate: cert._id }).select('result method userAgent createdAt').sort({ createdAt: -1 }).limit(50).lean(),
  ]);
  return ok(res, { certificate: data, history, verifications });
};
export const download = async (req, res) => {
  const cert = await load(req);
  if (cert.status === 'revoked' && (req.student || req.partner)) throw new AppError(410, 'This certificate was revoked and can no longer be downloaded');
  const buffer = await service.getPdf(cert);
  if (!req.student) await audit(reqCtx(req), 'certificate.downloaded', 'Certificate', cert._id, { summary: cert.certificateId });
  sendFile(res, { buffer, filename: `${cert.certificateId}.pdf`, type: PDF });
};
export const bulkDownload = async (req, res) => {
  const filter = { $and: [await sourceFilter(source(req), req, tableQuery(req.valid.query)), { status: 'valid' }] };
  const total = await Certificate.countDocuments(filter);
  if (!total) throw new AppError(404, 'No valid certificates match these filters');
  if (total > MAX_BULK) throw new AppError(422, `At most ${MAX_BULK} certificates can be downloaded at once. Narrow the filters.`);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="certificates.zip"');
  const zip = new ZipStream({ store: true });
  zip.on('error', () => res.destroy());
  zip.pipe(res);
  const add = promisify(zip.entry.bind(zip));
  for (const cert of await Certificate.find(filter)) {
    if (res.destroyed) return;
    await add(await service.getPdf(cert), { name: `${cert.studentName.replace(/[^\p{L}\p{N} -]/gu, '')} - ${cert.certificateId}.pdf` });
  }
  zip.finalize();
};
export const exportRecords = async (req, res) => {
  const { format } = req.valid.query;
  const rows = await sourceFirst(source(req), req, tableQuery(req.valid.query), 50_000);
  const columns = [
    ['Certificate ID', (r) => r.certificateId], ['Student', (r) => r.studentName], ['Course', (r) => r.courseName], ['Type', (r) => r.type], ['Status', (r) => r.status],
    ['Issue date', (r) => r.issueDate.toISOString().slice(0, 10)], ['Partner', (r) => r.partner?.organizationName ?? ''], ['Revocation reason', (r) => r.revokedReason ?? ''],
  ].map(([label, value]) => ({ label, value }));
  sendFile(res, { buffer: buildSheet(columns, rows, { format, sheetName: 'Certificates' }), filename: `certificates.${format}`, type: format === 'csv' ? 'text/csv; charset=utf-8' : XLSX_TYPE });
};
export const generate = async (req, res) => {
  const { certificate, created: isNew } = await service.issueCertificate(req.valid.body.enrollmentId, req.valid.body.type, { ctx: reqCtx(req) });
  if (!isNew) throw new AppError(409, `Certificate ${certificate.certificateId} already exists. Reissue it to replace it.`, { code: 'ALREADY_ISSUED' });
  created(res, certificate, `Certificate ${certificate.certificateId} issued`);
};
export const revoke = async (req, res) => ok(res, await service.revokeCertificate(req.valid.params.id, req.valid.body.reason, reqCtx(req)), 'Certificate revoked');
export const reissue = async (req, res) => { const c = await service.reissueCertificate(req.valid.params.id, req.valid.body.reason, reqCtx(req)); created(res, c, `Reissued as ${c.certificateId}`); };
export const verificationLogs = async (req, res) => paged(res, await querySource('admin-verifications', req, tableQuery(req.valid.query)));

// ---- templates ----
/** Without storage keys, and with the standard places the editor starts from. */
const templateView = ({ signatureKey, backgroundKey, ...t }, settings) => ({
  ...t, elements: t.elements ?? {}, hasSignature: Boolean(signatureKey), hasBackground: Boolean(backgroundKey), hasLogo: Boolean(settings.logoKey),
  standard: standard(t, { hasLogo: Boolean(settings.logoKey), logoScale: settings.certificateLogoScale }), required: REQUIRED,
});
export const templates = async (_req, res) => {
  const [list, settings] = await Promise.all([CertificateTemplate.find().lean(), Setting.current()]);
  ok(res, list.map((t) => templateView(t, settings)));
};
export const updateTemplate = async (req, res) => {
  const { type } = req.valid.params;
  if (req.valid.body.layout === 'own' && !(await CertificateTemplate.exists({ type, backgroundKey: { $ne: null } }))) throw new AppError(422, 'Upload your own background first', { code: 'NO_BACKGROUND', details: { layout: 'Upload your own background first' } });
  const template = await CertificateTemplate.findOneAndUpdate({ type }, req.valid.body, { returnDocument: 'after', runValidators: true }).lean();
  await audit(reqCtx(req), 'template.updated', 'CertificateTemplate', template._id, { summary: template.type });
  ok(res, templateView(template, await Setting.current()), 'Template saved. New certificates will use it.');
};
const sampleOf = (settings) => ({ certificateId: `${newCertificateId().slice(0, 10)}SAMPLE00`, studentName: 'Student Name', courseName: 'Course Name', organizationName: settings.organizationName, issueDate: new Date() });
export const previewTemplate = async (req, res) => {
  const [stored, settings] = await Promise.all([CertificateTemplate.findOne({ type: req.valid.params.type }).lean(), Setting.current()]);
  await sendBuffer(res.type(PDF), await renderCertificate(sampleOf(settings), service.designOf({ ...stored, ...req.valid.body }, settings)));
};
const extension = (first) => ({ 0x89: '.png', 0: '.ico' })[first] ?? '.jpg';
async function replaceImage(file, oldKey) {
  const key = `branding/${randomToken(12)}${extension(file.buffer[0])}`;
  await saveFile(key, file.buffer);
  if (oldKey && !(await service.pictureInUse(oldKey))) await removeFile(oldKey);
  return key;
}
export const uploadSignature = async (req, res) => {
  const template = await CertificateTemplate.findOne({ type: req.valid.params.type });
  template.signatureKey = await replaceImage(req.file, template.signatureKey);
  await template.save();
  await audit(reqCtx(req), 'template.signature', 'CertificateTemplate', template._id, { summary: template.type });
  ok(res, null, 'Signature saved');
};
/** Tried on a sample first: a damaged picture would otherwise stop every new certificate. */
export const uploadBackground = async (req, res) => {
  const [template, settings] = await Promise.all([CertificateTemplate.findOne({ type: req.valid.params.type }), Setting.current()]);
  const old = template.backgroundKey;
  const key = await replaceImage(req.file);
  try {
    await renderCertificate(sampleOf(settings), service.designOf({ ...template.toObject(), layout: 'own', backgroundKey: key }, settings));
  } catch {
    await removeFile(key);
    throw new AppError(415, 'This picture cannot be used. Save it again as a PNG or JPEG file.', { code: 'FILE_TYPE' });
  }
  template.backgroundKey = key; // shown once the design "own" is saved
  await template.save();
  if (old && !(await service.pictureInUse(old))) await removeFile(old);
  await audit(reqCtx(req), 'template.background', 'CertificateTemplate', template._id, { summary: template.type });
  ok(res, null, 'Background saved');
};
export const uploadLogo = async (req, res) => {
  const settings = await Setting.current();
  settings.logoKey = await replaceImage(req.file, settings.logoKey);
  await settings.save();
  await audit(reqCtx(req), 'settings.logo', 'Setting', 'main');
  ok(res, null, 'Logo saved');
};
export const uploadFavicon = async (req, res) => {
  const settings = await Setting.current();
  settings.faviconKey = await replaceImage(req.file, settings.faviconKey);
  await settings.save();
  await audit(reqCtx(req), 'settings.favicon', 'Setting', 'main');
  ok(res, null, 'Browser icon saved');
};
const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };
/** With ?v= the address changes along with the picture, so it can be kept for a day. */
const brandImage = (field, name) => async (req, res) => {
  const key = (await Setting.current())[field];
  const buffer = key && await readFile(key);
  if (!buffer) throw notFound(name);
  res.type(IMAGE_TYPES[key.slice(-4)]).set('Cache-Control', req.query.v ? 'public, max-age=86400, s-maxage=86400' : 'public, max-age=300').send(buffer);
};
export const logo = brandImage('logoKey', 'Logo');
export const favicon = brandImage('faviconKey', 'Browser icon');
