import mongoose from 'mongoose';
import { ENQUIRY_TYPES, LEAD_PRIORITIES, LEAD_STATUSES } from '../utils/constants.js';

const by = { type: mongoose.ObjectId, ref: 'User' };
const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254, index: true },
  phone: { type: String, trim: true, maxlength: 20 },
  organization: { type: String, trim: true, maxlength: 160 },
  source: { type: String, required: true, trim: true, maxlength: 60, index: true },
  enquiryType: { type: String, enum: ENQUIRY_TYPES, required: true },
  course: { type: mongoose.ObjectId, ref: 'Course' },
  message: { type: String, trim: true, maxlength: 3000 },
  assignedTo: { ...by, index: true },
  status: { type: String, enum: LEAD_STATUSES, default: 'new', index: true },
  priority: { type: String, enum: LEAD_PRIORITIES, default: 'medium' },
  followUpAt: Date,
  convertedAt: Date,
  notes: [{ text: { type: String, maxlength: 2000 }, by, byName: String, at: { type: Date, default: Date.now } }],
  history: [{ _id: false, change: String, by, byName: String, at: { type: Date, default: Date.now } }],
  deletedAt: Date,
}, { timestamps: true });
schema.index({ createdAt: -1 });
export default mongoose.model('Lead', schema);
