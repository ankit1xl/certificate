import mongoose from 'mongoose';
import { CERTIFICATE_TYPES } from '../utils/constants.js';

const schema = new mongoose.Schema({
  certificateId: { type: String, required: true, unique: true, immutable: true },
  student: { type: mongoose.ObjectId, ref: 'Student', required: true },
  course: { type: mongoose.ObjectId, ref: 'Course', required: true },
  enrollment: { type: mongoose.ObjectId, ref: 'Enrollment', required: true },
  partner: { type: mongoose.ObjectId, ref: 'Partner', default: null },
  type: { type: String, enum: CERTIFICATE_TYPES, required: true },
  // Printed values are frozen at issue time.
  studentName: { type: String, required: true },
  courseName: { type: String, required: true },
  organizationName: { type: String, required: true },
  issueDate: { type: Date, required: true },
  status: { type: String, enum: ['valid', 'revoked'], default: 'valid' },
  revokedAt: Date,
  revokedReason: { type: String, maxlength: 500 },
  // Exactly one current certificate per student + course + type; a reissue moves this flag to the new one.
  isCurrent: { type: Boolean, default: true },
  replaces: { type: mongoose.ObjectId, ref: 'Certificate' },
  fileKey: String,
  // Empty on certificates from before designs were kept: those are redrawn with the current template.
  design: { type: mongoose.ObjectId, ref: 'CertificateDesign' },
  source: { type: String, enum: ['automatic', 'manual', 'reissue'], required: true },
  issuedBy: { type: mongoose.ObjectId, ref: 'User' },
}, { timestamps: true });
schema.index({ student: 1, course: 1, type: 1 }, { unique: true, partialFilterExpression: { isCurrent: true } });
schema.index({ partner: 1, issueDate: -1 });
schema.index({ issueDate: -1 });
schema.index({ course: 1, type: 1 });
schema.index({ studentName: 1 });
export default mongoose.model('Certificate', schema);
