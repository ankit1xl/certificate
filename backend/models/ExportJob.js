// featureos:export-anywhere@1.0.1
import mongoose from 'mongoose';

// An export that took longer than the hand-off. The request is kept, so another process can start it again after a crash.
const schema = new mongoose.Schema({
  user: { type: mongoose.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['running', 'ready', 'failed', 'expired'], default: 'running' },
  source: { type: String, required: true },
  name: String,
  request: { type: Object, required: true },
  filename: { type: String, required: true },
  type: String,
  size: Number,
  rows: Number,
  fileKey: String,
  error: String,
  ip: String,
  attempts: { type: Number, default: 1 },
  // Renewed while someone is working on it. Once it passes, the job belongs to whoever claims it.
  leaseUntil: { type: Date, required: true },
  finishedAt: Date,
  expiresAt: Date,
}, { timestamps: true, minimize: false });
schema.index({ user: 1, status: 1 });
schema.index({ status: 1, leaseUntil: 1 });
schema.index({ status: 1, expiresAt: 1 });
schema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 86_400 });
export default mongoose.model('ExportJob', schema);
