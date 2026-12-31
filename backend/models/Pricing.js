import mongoose from 'mongoose';
import { CERTIFICATE_TYPES, PRICING_KINDS } from '../utils/constants.js';

// One document is one rule. Empty scope fields mean "applies to all"; the most specific live rule wins.
const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  kind: { type: String, enum: PRICING_KINDS, required: true },
  valueType: { type: String, enum: ['flat', 'percent'], required: true },
  // Major units (rupees) for flat, 0-100 for percent.
  value: { type: Number, required: true, min: 0 },
  course: { type: mongoose.ObjectId, ref: 'Course', default: null },
  certificateType: { type: String, enum: [...CERTIFICATE_TYPES, null], default: null },
  partner: { type: mongoose.ObjectId, ref: 'Partner', default: null },
  minQuantity: { type: Number, min: 1, default: 1 },
  effectiveFrom: { type: Date, default: Date.now },
  effectiveTo: { type: Date, default: null },
  isActive: { type: Boolean, default: true },
  version: { type: Number, default: 1 },
  deletedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ isActive: 1, deletedAt: 1, kind: 1 });
schema.index({ partner: 1 });
export default mongoose.model('Pricing', schema);
