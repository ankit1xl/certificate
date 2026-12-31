import mongoose from 'mongoose';
import { CERTIFICATE_TYPES } from '../utils/constants.js';

// An entitlement is the right to earn one certificate type. It turns active once paid for (or granted by an admin).
const entitlementSchema = new mongoose.Schema({
  certificateType: { type: String, enum: CERTIFICATE_TYPES, required: true },
  status: { type: String, enum: ['pending', 'active', 'refunded'], required: true },
  upload: { type: mongoose.ObjectId, ref: 'ExcelUpload' },
  payment: { type: mongoose.ObjectId, ref: 'Payment' },
  activatedAt: Date,
}, { _id: false });

const schema = new mongoose.Schema({
  student: { type: mongoose.ObjectId, ref: 'Student', required: true },
  course: { type: mongoose.ObjectId, ref: 'Course', required: true },
  partner: { type: mongoose.ObjectId, ref: 'Partner', default: null },
  source: { type: String, enum: ['admin', 'partner'], required: true },
  status: { type: String, enum: ['pending_payment', 'active', 'completed', 'cancelled'], required: true },
  entitlements: [entitlementSchema],
  completedMaterials: [mongoose.ObjectId],
  progressPercent: { type: Number, min: 0, max: 100, default: 0 },
  markedCompleteBy: { type: mongoose.ObjectId, ref: 'User' },
  sessionsAttended: { type: Number, min: 0, default: 0 },
  attendancePercent: { type: Number, min: 0, max: 100, default: 0 },
  completedAt: Date,
  // The order that opened this enrollment, until its student has been told.
  announceFor: { type: mongoose.ObjectId, select: false },
}, { timestamps: true });
schema.index({ student: 1, course: 1 }, { unique: true });
schema.index({ partner: 1, createdAt: -1 });
schema.index({ course: 1, status: 1 });
schema.index({ 'entitlements.upload': 1 });
schema.index({ 'entitlements.payment': 1 });
schema.methods.entitlement = function entitlement(type) {
  return this.entitlements.find((e) => e.certificateType === type);
};
export default mongoose.model('Enrollment', schema);
