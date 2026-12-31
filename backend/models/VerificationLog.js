import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  certificate: { type: mongoose.ObjectId, ref: 'Certificate', index: true },
  queriedId: { type: String, maxlength: 40 },
  result: { type: String, enum: ['valid', 'revoked', 'invalid'], required: true },
  method: { type: String, enum: ['manual', 'link'], default: 'link' },
  ipHash: String,
  userAgent: { type: String, maxlength: 300 },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ createdAt: -1 });
export default mongoose.model('VerificationLog', schema);
