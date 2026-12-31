import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  user: { type: mongoose.ObjectId, ref: 'User' },
  email: String,
  success: { type: Boolean, required: true },
  reason: String,
  ip: String,
  userAgent: { type: String, maxlength: 300 },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 180 },
});
schema.index({ user: 1, createdAt: -1 });
export default mongoose.model('LoginHistory', schema);
