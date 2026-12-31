import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  user: { type: mongoose.ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  previousTokenHash: { type: String, index: true },
  rotatedAt: Date,
  ip: String,
  userAgent: { type: String, maxlength: 300 },
  revokedAt: Date,
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });
export default mongoose.model('Session', schema);
