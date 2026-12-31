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
  country: { type: String, uppercase: true, minlength: 2, maxlength: 2 }, // partners from before the documents have none
  // Private papers. The storage key is left out of every normal read, so it cannot reach a browser.
  documents: [{
    _id: false, key: { type: String, enum: ['registration', 'tax', 'other'], required: true }, originalName: { type: String, maxlength: 255 },
    contentType: String, size: Number, uploadedAt: Date, storageKey: { type: String, required: true, select: false },
  }],
  gstNumber: { type: String, trim: true, uppercase: true },
  status: { type: String, enum: PARTNER_STATUSES, default: 'pending', index: true },
  statusReason: { type: String, maxlength: 500 },
  approvedAt: Date,
  approvedBy: { type: mongoose.ObjectId, ref: 'User' },
}, { timestamps: true });
export default mongoose.model('Partner', schema);
