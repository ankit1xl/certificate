import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  user: { type: mongoose.ObjectId, ref: 'User', required: true, unique: true },
  name: { type: String, required: true, trim: true, maxlength: 120, index: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, trim: true, maxlength: 20 },
  address: { type: String, trim: true, maxlength: 400 },
  source: { type: String, enum: ['admin', 'partner', 'self'], required: true },
  // The import that created this record, so a cancelled import can remove it again.
  createdByUpload: { type: mongoose.ObjectId, ref: 'ExcelUpload' },
  isActive: { type: Boolean, default: true },
  deletedAt: Date,
}, { timestamps: true });
schema.index({ createdAt: -1 });
schema.index({ createdByUpload: 1 }, { sparse: true });
export default mongoose.model('Student', schema);
