import mongoose from 'mongoose';
import { PARTNER_STATUSES } from '../utils/constants.js';

const schema = new mongoose.Schema({
  user: { type: mongoose.ObjectId, ref: 'User', required: true, unique: true },
  organizationName: { type: String, required: true, trim: true, maxlength: 160 },
  contactPerson: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, required: true, trim: true, maxlength: 20 },
  address: { type: String, trim: true, maxlength: 400 },
  organizationType: { type: String, trim: true, maxlength: 80 },
  gstNumber: { type: String, trim: true, uppercase: true },
  status: { type: String, enum: PARTNER_STATUSES, default: 'pending', index: true },
  statusReason: { type: String, maxlength: 500 },
  approvedAt: Date,
  approvedBy: { type: mongoose.ObjectId, ref: 'User' },
}, { timestamps: true });
export default mongoose.model('Partner', schema);
