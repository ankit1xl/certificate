import Certificate from '../models/Certificate.js';
import CertificateDesign from '../models/CertificateDesign.js';
import CertificateTemplate from '../models/CertificateTemplate.js';
import Course from '../models/Course.js';
import Enrollment from '../models/Enrollment.js';
import ExamAttempt from '../models/ExamAttempt.js';
import Setting from '../models/Setting.js';
import Student from '../models/Student.js';
import VerificationLog from '../models/VerificationLog.js';
import defaults from '../templates/certificates/defaults.js';
import AppError, { isDuplicateKey, notFound } from '../utils/AppError.js';
import { audit } from '../utils/audit.js';
import { hashIp, newCertificateId, sha256 } from '../utils/crypto.js';
import env from '../config/env.js';
import { queueEmail } from './emailService.js';
import { b, notify } from './notifyService.js';
import { renderCertificate } from './pdfService.js';
import { verificationUrl } from './qrService.js';
import { syncSearch } from './search/index.js';
import { readFile, saveFile } from './storageService.js';

export const ensureTemplates = () => Promise.all(defaults.map((t) => CertificateTemplate.updateOne({ type: t.type }, { $setOnInsert: t }, { upsert: true })));

const LOOK = ['layout', 'title', 'preamble', 'body', 'extra', 'primaryColor', 'accentColor', 'paperColor', 'elements', 'signatoryName', 'signatoryTitle', 'signatureKey', 'backgroundKey'];
/** A template with the logo settings: everything the drawing needs. */
export const designOf = (template, settings) => ({ ...Object.fromEntries(LOOK.map((k) => [k, template[k]]).filter(([, v]) => v !== undefined)), logoKey: settings.logoKey, logoScale: settings.certificateLogoScale });
async function currentDesign(type) {
  const [template, settings] = await Promise.all([CertificateTemplate.findOne({ type }).lean(), Setting.current()]);
  return designOf(template, settings);
}
/** Keeps today's look for a new certificate, so it can be drawn again exactly like this in years. */
async function keepDesign(type) {
  const data = await currentDesign(type);
  const hash = sha256(JSON.stringify(data));
  const keep = () => CertificateDesign.findOneAndUpdate({ hash }, { $setOnInsert: { data } }, { upsert: true, returnDocument: 'after' });
  return (await keep().catch((err) => { if (isDuplicateKey(err)) return keep(); throw err; }))._id;
}
/** A picture that an issued certificate still needs must stay in storage. */
export const pictureInUse = (key) => CertificateDesign.exists({ $or: ['signatureKey', 'backgroundKey', 'logoKey'].map((k) => ({ [`data.${k}`]: key })) });

/** Returns the list of unmet conditions; an empty list means eligible. */
export async function unmetConditions(enrollment, course, type) {
  const unmet = [];
  const rules = course.eligibility;
  const entitlement = enrollment.entitlements.find((e) => e.certificateType === type);
  if (!course.certificateTypes.includes(type)) unmet.push(`${course.title} does not offer this certificate type`);
  if (!entitlement) unmet.push('This certificate type is not included in the enrollment');
  else if (entitlement.status === 'pending') unmet.push('Payment is pending');
  else if (entitlement.status !== 'active') unmet.push('The fee was refunded');
  if (enrollment.status === 'cancelled') unmet.push('The enrollment is cancelled');

  if (type === 'attendance') {
    if (!rules.attendance.totalSessions) unmet.push('The course has no sessions configured');
    else if (enrollment.attendancePercent < rules.attendance.thresholdPercent) {
      unmet.push(`Attendance is ${enrollment.attendancePercent}%, ${rules.attendance.thresholdPercent}% is required`);
    }
    return unmet;
  }
  if (enrollment.status !== 'completed') unmet.push('The course is not completed');
  if (enrollment.attendancePercent < rules.completion.minAttendancePercent) {
    unmet.push(`Attendance is ${enrollment.attendancePercent}%, ${rules.completion.minAttendancePercent}% is required`);
  }
  if (type === 'expert') {
    if (!rules.expert.exam) unmet.push('The course has no expert examination configured');
    else if (!(await ExamAttempt.exists({ exam: rules.expert.exam, student: enrollment.student, passed: true }))) {
      unmet.push('The expert examination has not been passed');
    }
  }
  return unmet;
}

/** Inserts with a fresh ID, retrying on the (one in a trillion) ID clash. The unique index is the final guard. */
async function insertCertificate(fields) {
  const design = await keepDesign(fields.type);
  for (let i = 0; i < 5; i += 1) {
    try {
      return await Certificate.create({ ...fields, design, certificateId: newCertificateId() });
    } catch (err) {
      if (!isDuplicateKey(err) || !err.keyPattern?.certificateId) throw err;
    }
  }
  throw new Error('Could not allocate a certificate ID');
}

export async function buildPdf(cert) {
  const kept = cert.design && await CertificateDesign.findById(cert.design).lean();
  const buffer = await renderCertificate(cert, kept?.data ?? await currentDesign(cert.type));
  // The stored copy only saves time, so a storage fault must not keep someone from their certificate.
  try {
    const fileKey = await saveFile(`certificates/${cert.certificateId}.pdf`, buffer);
    await Certificate.updateOne({ _id: cert._id }, { fileKey });
  } catch (err) { console.error(`PDF for ${cert.certificateId} was not stored:`, err.message); }
  return buffer;
}
async function storedPdf(cert) {
  try { return cert.fileKey && await readFile(cert.fileKey); } catch (err) { console.error(`PDF for ${cert.certificateId} could not be read:`, err.message); return null; }
}
/** Stored PDF, rebuilt if it is missing or cannot be read. */
export const getPdf = async (cert) => await storedPdf(cert) || buildPdf(cert);

async function afterIssue(cert, student, ctx, action) {
  await audit(ctx, action, 'Certificate', cert._id, { summary: `${cert.certificateId} (${cert.type}) for ${cert.studentName}` });
  await syncSearch('certificates', cert._id);
  await notify({
    userId: student.user, actorId: ctx?.user?._id, kind: 'certificate_issued', href: '/student/certificates',
    parts: action === 'certificate.reissued' ? ['Your certificate for ', b(cert.courseName), ' was replaced. The new ID is ', b(cert.certificateId)] : ['Your ', b(cert.courseName), ` ${cert.type} certificate is ready`],
  });
  try { await buildPdf(cert); } catch (err) { console.error(`PDF for ${cert.certificateId} failed, will retry on download:`, err.message); }
  await queueEmail({
    user: student.user, to: student.email, template: 'certificateIssued',
    data: { name: cert.studentName, type: cert.type, course: cert.courseName, certificateId: cert.certificateId, url: `${env.APP_URL}/student/certificates` },
  });
}

/** Issues one certificate if its rules are met. Returns the existing one when already issued. */
export async function issueCertificate(enrollmentId, type, { ctx, source = 'manual' } = {}) {
  const enrollment = await Enrollment.findById(enrollmentId);
  if (!enrollment) throw notFound('Enrollment');
  const key = { student: enrollment.student, course: enrollment.course, type, isCurrent: true };
  const existing = await Certificate.findOne(key);
  if (existing) return { certificate: existing, created: false };
  const [course, student, settings] = await Promise.all([
    Course.findById(enrollment.course), Student.findOne({ _id: enrollment.student, deletedAt: null }), Setting.current(),
  ]);
  if (!student) throw notFound('Student');
  const unmet = await unmetConditions(enrollment, course, type);
  if (unmet.length) throw new AppError(422, `Not eligible yet: ${unmet.join('; ')}`, { code: 'NOT_ELIGIBLE', details: unmet });
  let certificate;
  try {
    certificate = await insertCertificate({
      ...key, enrollment: enrollment._id, partner: enrollment.partner, source, issuedBy: ctx?.user?._id,
      studentName: student.name, courseName: course.title, organizationName: settings.organizationName, issueDate: new Date(),
    });
  } catch (err) {
    if (isDuplicateKey(err)) return { certificate: await Certificate.findOne(key), created: false };
    throw err;
  }
  await afterIssue(certificate, student, ctx, 'certificate.issued');
  return { certificate, created: true };
}

/** Called whenever attendance, progress, exam results or payment change. Safe to call repeatedly. */
export async function issueEligible(enrollmentId) {
  if (!(await Setting.current()).autoIssueCertificates) return [];
  const enrollment = await Enrollment.findById(enrollmentId);
  const issued = [];
  for (const { certificateType, status } of enrollment?.entitlements ?? []) {
    if (status !== 'active') continue;
    try {
      const { certificate, created } = await issueCertificate(enrollmentId, certificateType, { source: 'automatic' });
      if (created) issued.push(certificate);
    } catch (err) {
      if (err.code !== 'NOT_ELIGIBLE') throw err;
    }
  }
  return issued;
}

export async function revokeCertificate(id, reason, ctx) {
  const cert = await Certificate.findOneAndUpdate({ _id: id, status: 'valid' }, { status: 'revoked', revokedAt: new Date(), revokedReason: reason }, { returnDocument: 'after' });
  if (!cert) throw (await Certificate.exists({ _id: id })) ? new AppError(409, 'This certificate is already revoked') : notFound('Certificate');
  await audit(ctx, 'certificate.revoked', 'Certificate', cert._id, { summary: `${cert.certificateId}: ${reason}` });
  await syncSearch('certificates', cert._id);
  const student = await Student.findById(cert.student);
  await queueEmail({ user: student.user, to: student.email, template: 'certificateRevoked', data: { name: cert.studentName, course: cert.courseName, certificateId: cert.certificateId } });
  await notify({ userId: student.user, actorId: ctx?.user?._id, kind: 'certificate_revoked', parts: ['Your certificate ', b(cert.certificateId), ' for ', b(cert.courseName), ' was revoked'], href: '/student/certificates' });
  return cert;
}

/** Replaces a certificate with a new ID using the student's current name. The old one becomes revoked. */
export async function reissueCertificate(id, reason, ctx) {
  // Claiming isCurrent atomically makes a double click harmless.
  const old = await Certificate.findOneAndUpdate({ _id: id, isCurrent: true }, { isCurrent: false });
  if (!old) throw (await Certificate.exists({ _id: id })) ? new AppError(409, 'This certificate was already replaced') : notFound('Certificate');
  let fresh; let student;
  try {
    const [course, s, settings] = await Promise.all([Course.findById(old.course), Student.findById(old.student), Setting.current()]);
    student = s;
    fresh = await insertCertificate({
      student: old.student, course: old.course, enrollment: old.enrollment, partner: old.partner, type: old.type,
      studentName: student.name, courseName: course.title, organizationName: settings.organizationName,
      issueDate: new Date(), source: 'reissue', issuedBy: ctx.user._id, replaces: old._id,
    });
  } catch (err) {
    await Certificate.updateOne({ _id: old._id }, { isCurrent: true });
    throw err;
  }
  await Certificate.updateOne({ _id: old._id, status: 'valid' }, { status: 'revoked', revokedAt: new Date(), revokedReason: `Reissued: ${reason}` });
  await syncSearch('certificates', old._id);
  await audit(ctx, 'certificate.replaced', 'Certificate', old._id, { summary: `${old.certificateId} replaced by ${fresh.certificateId}: ${reason}` });
  await afterIssue(fresh, student, ctx, 'certificate.reissued');
  return fresh;
}

/** Public check. Returns only what is needed to confirm authenticity. */
export async function verifyCertificate(rawId, { method, ip, userAgent }) {
  const certificateId = rawId.trim().toUpperCase();
  const cert = await Certificate.findOne({ certificateId }).lean();
  const result = cert?.status ?? 'invalid';
  await VerificationLog.create({ certificate: cert?._id, queriedId: certificateId.slice(0, 40), result, method, ipHash: hashIp(ip), userAgent });
  if (!cert) return { status: 'invalid', certificateId };
  if (result === 'revoked') return { status: 'revoked', certificateId, revokedAt: cert.revokedAt, organizationName: cert.organizationName };
  const { studentName, courseName, type, issueDate, organizationName } = cert;
  return { status: 'valid', certificateId, studentName, courseName, type, issueDate, organizationName };
}

const TYPE_LABEL = { attendance: 'Attendance', completion: 'Completion', expert: 'Expert' };
/** LinkedIn's public share and add-to-profile links. Neither includes the student's name. */
export function withSharing(cert) {
  const url = verificationUrl(cert.certificateId);
  const issued = new Date(cert.issueDate);
  const profile = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME', name: `${cert.courseName} - ${TYPE_LABEL[cert.type]} Certificate`, organizationName: cert.organizationName,
    issueYear: issued.getUTCFullYear(), issueMonth: issued.getUTCMonth() + 1, certUrl: url, certId: cert.certificateId,
  });
  return {
    ...cert, verificationUrl: url,
    linkedInShareUrl: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    linkedInProfileUrl: `https://www.linkedin.com/profile/add?${profile}`,
  };
}
