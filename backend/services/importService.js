import { z } from 'zod';
import Course from '../models/Course.js';
import Enrollment from '../models/Enrollment.js';
import LessonProgress from '../models/LessonProgress.js';
import ExcelUpload from '../models/ExcelUpload.js';
import Payment from '../models/Payment.js';
import Student from '../models/Student.js';
import User from '../models/User.js';
import env from '../config/env.js';
import AppError, { isDuplicateKey, notFound } from '../utils/AppError.js';
import { audit } from '../utils/audit.js';
import { background } from '../utils/background.js';
import { CERTIFICATE_TYPES, ROLES } from '../utils/constants.js';
import { newOrderRef, sha256 } from '../utils/crypto.js';
import { formatMoney } from '../utils/money.js';
import { queueEmail } from './emailService.js';
import { parseStudentSheet } from './excelService.js';
import { b, notify, staffWith } from './notifyService.js';
import { fulfilPayment } from './paymentService.js';
import { quoteUpload } from './pricingService.js';
import { syncSearch } from './search/index.js';

const emailSchema = z.email().max(254);
const PHONE = /^\+?[\d\s()-]{7,20}$/;

/** Checks every row against the file itself and the database. Never writes. */
async function validateRows(rows, partnerId) {
  const courses = (await Course.find({ isPublished: true, archivedAt: null })).filter((c) => c.isOpenToPartner(partnerId));
  const byName = new Map(courses.flatMap((c) => [[c.title.toLowerCase(), c], [c.code.toLowerCase(), c]]));
  const emails = [...new Set(rows.map((r) => r.email.toLowerCase()))];
  const users = new Map((await User.find({ email: { $in: emails } }).select('email role isActive deletedAt').lean()).map((u) => [u.email, u]));
  const students = new Map((await Student.find({ email: { $in: emails } }).select('email name').lean()).map((s) => [s.email, s]));
  const enrollments = new Map((await Enrollment.find({ student: { $in: [...students.values()].map((s) => s._id) } }).lean()).map((e) => [`${e.student}|${e.course}`, e]));

  const seen = new Map(); const names = new Map(); const feeCharged = new Set();
  const items = [];
  const checked = rows.map((raw) => {
    const row = { ...raw, email: raw.email.toLowerCase(), certificateType: raw.certificateType.toLowerCase().replace(/ certificate$/, '') };
    const problems = []; const notes = [];
    if (!row.name) problems.push('Student name is required');
    else if (row.name.length < 2 || row.name.length > 120) problems.push('Student name must be 2 to 120 characters');
    if (!row.email) problems.push('Email is required');
    else if (!emailSchema.safeParse(row.email).success) problems.push('Email is not valid');
    if (row.phone && !PHONE.test(row.phone)) problems.push('Phone number is not valid');
    const course = byName.get(row.course.toLowerCase());
    if (!row.course) problems.push('Course is required');
    else if (!course) problems.push('Course was not found or is not available to you');
    if (!CERTIFICATE_TYPES.includes(row.certificateType)) problems.push('Certificate type must be Attendance, Completion or Expert');
    else if (course && !course.certificateTypes.includes(row.certificateType)) problems.push(`${course.title} does not offer this certificate type`);

    const user = users.get(row.email); const student = students.get(row.email);
    if (user && (user.role !== ROLES.STUDENT || user.deletedAt || !user.isActive)) problems.push('This email cannot be used for a student');
    const earlierName = names.get(row.email);
    if (earlierName && earlierName !== row.name.toLowerCase()) problems.push('The same email appears with a different name in this file');
    else if (row.email) names.set(row.email, row.name.toLowerCase());
    const key = `${row.email}|${course?._id}|${row.certificateType}`;
    if (course && seen.has(key)) problems.push(`Duplicate of row ${seen.get(key)}`);
    else if (course) seen.set(key, row.rowNumber);

    const enrollment = student && course && enrollments.get(`${student._id}|${course._id}`);
    if (enrollment) {
      const held = enrollment.entitlements.find((e) => e.certificateType === row.certificateType);
      if (String(enrollment.partner) !== String(partnerId)) problems.push('This student is already enrolled in this course');
      else if (enrollment.status === 'cancelled') problems.push('This enrollment was cancelled. Contact the administrator.');
      else if (held) problems.push('This student is already registered for this certificate');
    }
    if (student && student.name.toLowerCase() !== row.name.toLowerCase()) notes.push('This email is already registered. The registered name will be used on certificates.');

    const valid = problems.length === 0;
    if (valid) {
      const feeKey = `${row.email}|${course._id}`;
      const paidBefore = enrollment?.entitlements.some((e) => e.status !== 'refunded');
      items.push({ course: course._id, courseTitle: course.title, certificateType: row.certificateType, chargeCourseFee: !paidBefore && !feeCharged.has(feeKey) });
      feeCharged.add(feeKey);
    }
    return { ...row, courseId: course?._id, valid, problems, notes };
  });
  return { rows: checked, items };
}

/** A missing price should not hide the row errors, so it is reported next to the preview. */
async function previewQuote(partnerId, items) {
  if (!items.length) return { quote: null };
  try {
    return { quote: await quoteUpload(partnerId, items) };
  } catch (err) {
    if (err.code !== 'PRICE_NOT_SET') throw err;
    return { quote: null, pricingProblem: err.message };
  }
}

export async function createPreview(partner, user, file) {
  const fileHash = sha256(file.buffer);
  const earlier = await ExcelUpload.findOne({ partner: partner._id, fileHash, status: { $in: ['processing', 'confirmed'] } });
  if (earlier) throw new AppError(409, `This exact file was already imported on ${new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'Asia/Kolkata' }).format(earlier.createdAt)}.`, { code: 'DUPLICATE_UPLOAD', details: { uploadId: earlier._id } });
  const { rows, items } = await validateRows(parseStudentSheet(file.buffer, env.MAX_IMPORT_ROWS), partner._id);
  const replaced = await ExcelUpload.distinct('_id', { partner: partner._id, fileHash, status: 'preview' });
  await ExcelUpload.deleteMany({ _id: { $in: replaced }, status: 'preview' });
  const upload = await ExcelUpload.create({
    partner: partner._id, uploadedBy: user._id, originalName: file.originalname, fileSize: file.size, fileHash,
    totalRows: rows.length, validRows: items.length, invalidRows: rows.length - items.length, rows,
  });
  await syncSearch('uploads', [...replaced, upload._id]);
  return { upload: upload.toObject(), ...(await previewQuote(partner._id, items)) };
}

export async function getUpload(partnerId, id) {
  const upload = await ExcelUpload.findOne({ _id: id, partner: partnerId }).select('+rows').populate('payment', 'orderRef status amount currency').lean();
  if (!upload) throw notFound('Upload');
  if (upload.status !== 'preview') return { upload };
  const { rows, items } = await validateRows(upload.rows, partnerId);
  return { upload: { ...upload, rows, validRows: items.length, invalidRows: rows.length - items.length }, ...(await previewQuote(partnerId, items)) };
}

const ignoreDuplicates = (err) => { if (!isDuplicateKey(err) && err.name !== 'MongoBulkWriteError') throw err; };

async function writeRecords(upload, rows) {
  const people = new Map(rows.map((r) => [r.email, r]));
  const emails = [...people.keys()];
  const existing = new Set((await User.find({ email: { $in: emails } }).select('email').lean()).map((u) => u.email));
  const fresh = emails.filter((e) => !existing.has(e));
  // New accounts have no password; the owner sets one through the emailed link.
  await User.insertMany(fresh.map((email) => ({ name: people.get(email).name, email, role: ROLES.STUDENT })), { ordered: false }).catch(ignoreDuplicates);
  const users = await User.find({ email: { $in: emails }, role: ROLES.STUDENT }).select('email').lean();
  await Student.bulkWrite(users.map((u) => ({
    updateOne: {
      filter: { user: u._id }, upsert: true,
      update: { $setOnInsert: { name: people.get(u.email).name, email: u.email, phone: people.get(u.email).phone || undefined, source: 'partner', isActive: true, createdByUpload: upload._id } },
    },
  })), { ordered: false });
  const students = new Map((await Student.find({ email: { $in: emails } }).select('email').lean()).map((s) => [s.email, s._id]));

  await Enrollment.bulkWrite(rows.map((r) => ({
    updateOne: {
      filter: { student: students.get(r.email), course: r.courseId }, upsert: true,
      update: { $setOnInsert: { partner: upload.partner, source: 'partner', status: 'pending_payment', entitlements: [], progressPercent: 0, attendancePercent: 0, sessionsAttended: 0 } },
    },
  })), { ordered: false }).catch(ignoreDuplicates);
  // The $ne guard means two simultaneous imports can never both register the same certificate.
  await Enrollment.bulkWrite(rows.map((r) => ({
    updateOne: {
      filter: { student: students.get(r.email), course: r.courseId, partner: upload.partner, status: { $ne: 'cancelled' }, 'entitlements.certificateType': { $ne: r.certificateType } },
      update: { $push: { entitlements: { certificateType: r.certificateType, status: 'pending', upload: upload._id } } },
    },
  })), { ordered: false });
  const written = await Enrollment.find({ 'entitlements.upload': upload._id }).select('entitlements').lean();
  return written.flatMap((e) => e.entitlements.filter((x) => String(x.upload) === String(upload._id)).map((x) => ({ enrollment: e._id, certificateType: x.certificateType })));
}

/** Undoes an unpaid import. Safe to run more than once. */
export async function rollbackUpload(uploadId) {
  const ids = await Enrollment.distinct('_id', { 'entitlements.upload': uploadId });
  const touched = await Enrollment.distinct('student', { _id: { $in: ids } });
  await Enrollment.updateMany({ _id: { $in: ids } }, { $pull: { entitlements: { upload: uploadId, status: 'pending' } } });
  const upload = await ExcelUpload.findById(uploadId).select('partner').lean();
  const unused = { partner: upload.partner, status: 'pending_payment', entitlements: { $size: 0 } };
  const unusedIds = await Enrollment.distinct('_id', unused);
  await Enrollment.deleteMany({ ...unused, _id: { $in: unusedIds } });
  const kept = new Set((await Enrollment.distinct('_id', { _id: { $in: unusedIds } })).map(String));
  await LessonProgress.deleteMany({ enrollment: { $in: unusedIds.filter((x) => !kept.has(String(x))) } });
  const created = await Student.find({ createdByUpload: uploadId }).select('user').lean();
  const inUse = new Set((await Enrollment.distinct('student', { student: { $in: created.map((s) => s._id) } })).map(String));
  const orphans = created.filter((s) => !inUse.has(String(s._id)));
  const removable = new Set((await User.find({ _id: { $in: orphans.map((s) => s.user) }, invitedAt: null, lastLoginAt: null }).select('_id').lean()).map((u) => String(u._id)));
  const remove = orphans.filter((s) => removable.has(String(s.user)));
  await Student.deleteMany({ _id: { $in: remove.map((s) => s._id) } });
  await User.deleteMany({ _id: { $in: remove.map((s) => s.user) } });
  // Awaited: a student this partner no longer has must leave their search at once.
  await syncSearch('students', [...touched, ...created.map((s) => s._id)]);
}

export async function confirmUpload(partner, id, ctx) {
  const unpaidFee = await Payment.exists({ partner: partner._id, purpose: 'partner_registration', status: { $in: ['pending', 'initiated', 'failed'] } });
  if (unpaidFee) throw new AppError(402, 'Pay the partner registration fee before importing students.', { code: 'REGISTRATION_FEE_DUE' });
  let upload;
  try {
    upload = await ExcelUpload.findOneAndUpdate(
      { _id: id, partner: partner._id, status: 'preview' }, { status: 'processing', processingAt: new Date() }, { returnDocument: 'after' },
    ).select('+rows');
  } catch (err) {
    if (isDuplicateKey(err)) throw new AppError(409, 'This exact file was already imported.', { code: 'DUPLICATE_UPLOAD' });
    throw err;
  }
  if (!upload) throw (await ExcelUpload.exists({ _id: id, partner: partner._id })) ? new AppError(409, 'This upload was already confirmed or cancelled') : notFound('Upload');

  let payment;
  try {
    const { rows, items } = await validateRows(upload.rows.map((r) => r.toObject()), partner._id);
    if (!items.length) throw new AppError(422, 'There are no valid rows to import');
    const quote = await quoteUpload(partner._id, items);
    const written = await writeRecords(upload, rows.filter((r) => r.valid));
    if (written.length !== items.length) throw new AppError(409, 'Some students were changed by another import. Review the preview and confirm again.', { code: 'IMPORT_CONFLICT' });
    payment = await Payment.create({
      orderRef: newOrderRef(), purpose: 'student_upload', partner: partner._id, upload: upload._id, items: written,
      pricingSnapshot: quote, amount: quote.total, currency: quote.currency,
    });
    await Enrollment.updateMany({ 'entitlements.upload': upload._id }, { $set: { 'entitlements.$[e].payment': payment._id } }, { arrayFilters: [{ 'e.upload': upload._id }] });
    await ExcelUpload.updateOne({ _id: upload._id }, {
      status: 'confirmed', confirmedAt: new Date(), payment: payment._id, rows,
      importedRows: items.length, validRows: items.length, invalidRows: rows.length - items.length,
    });
  } catch (err) {
    if (payment) await Payment.deleteOne({ _id: payment._id });
    await rollbackUpload(upload._id);
    await ExcelUpload.updateOne({ _id: upload._id }, { status: 'preview' });
    throw err;
  }
  await audit(ctx, 'upload.confirmed', 'ExcelUpload', upload._id, { summary: `${payment.items.length} rows from ${upload.originalName}` });
  await queueEmail({
    user: partner.user, to: partner.email, template: 'uploadCompleted',
    data: { name: partner.contactPerson, count: payment.items.length, file: upload.originalName, due: payment.amount ? formatMoney(payment.amount) : null, url: `${env.APP_URL}/partner/uploads/${upload._id}` },
  });
  await syncSearch('uploads', upload._id);
  await syncSearch('payments', payment._id);
  // Not awaited: a file can hold 5,000 students and the partner should not wait for the index.
  background('Search index of imported students', async () => syncSearch('students', await Enrollment.distinct('student', { 'entitlements.upload': upload._id })));
  await notify({
    userId: await staffWith('partners.manage'), actorId: ctx?.user?._id, kind: 'upload_imported', href: `/admin/partners/${partner._id}`,
    parts: [b(partner.organizationName), ` imported ${payment.items.length} ${payment.items.length === 1 ? 'row' : 'rows'} from `, b(upload.originalName)],
  });
  if (payment.amount === 0) payment = await fulfilPayment(payment._id, { method: 'free' });
  return payment;
}

/** Puts imports interrupted by a crash back into preview so the partner can confirm again. */
export async function recoverStuckUploads() {
  const stuck = await ExcelUpload.find({ status: 'processing', processingAt: { $lt: new Date(Date.now() - 10 * 60_000) } });
  for (const u of stuck) {
    // Claimed first: a second process must not undo the import again after the partner has confirmed it anew.
    const claimed = await ExcelUpload.updateOne({ _id: u._id, status: 'processing', processingAt: u.processingAt }, { processingAt: new Date() });
    if (!claimed.modifiedCount) continue;
    const unpaid = await Payment.findOneAndDelete({ upload: u._id, status: 'pending' });
    await syncSearch('payments', unpaid?._id);
    await rollbackUpload(u._id);
    await ExcelUpload.updateOne({ _id: u._id, status: 'processing' }, { status: 'preview' });
    await syncSearch('uploads', u._id);
  }
}
