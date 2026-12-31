import mongoose from 'mongoose';
import { CERTIFICATE_TYPES } from '../utils/constants.js';

const percent = (def) => ({ type: Number, min: 0, max: 100, default: def });
const materialSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  type: { type: String, enum: ['link', 'video', 'text'], required: true },
  url: { type: String, maxlength: 1000 },
  body: { type: String, maxlength: 20000 },
});

const schema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 30 },
  slug: { type: String, required: true, unique: true },
  summary: { type: String, trim: true, maxlength: 300 },
  description: { type: String, trim: true, maxlength: 10000 },
  level: { type: String, enum: ['beginner', 'intermediate', 'advanced'], default: 'beginner' },
  durationHours: { type: Number, min: 0, default: 0 },
  materials: [materialSchema],
  certificateTypes: [{ type: String, enum: CERTIFICATE_TYPES }],
  eligibility: {
    attendance: { totalSessions: { type: Number, min: 0, default: 0 }, thresholdPercent: percent(75) },
    completion: { requiredProgressPercent: percent(100), minAttendancePercent: percent(0) },
    expert: { exam: { type: mongoose.ObjectId, ref: 'Exam' } },
  },
  partnerAccess: { type: String, enum: ['all', 'assigned'], default: 'all' },
  assignedPartners: [{ type: mongoose.ObjectId, ref: 'Partner' }],
  isPublished: { type: Boolean, default: false },
  archivedAt: Date,
}, { timestamps: true });
schema.index({ isPublished: 1, archivedAt: 1 });
schema.methods.isOpenToPartner = function isOpenToPartner(partnerId) {
  return this.isPublished && !this.archivedAt
    && (this.partnerAccess === 'all' || this.assignedPartners.some((p) => p.equals(partnerId)));
};
export default mongoose.model('Course', schema);
