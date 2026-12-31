import mongoose from 'mongoose';

// Doubles as the email outbox: a background worker delivers queued records and retries failures.
const schema = new mongoose.Schema({
  user: { type: mongoose.ObjectId, ref: 'User' },
  to: { type: String, required: true },
  template: { type: String, required: true },
  subject: { type: String, required: true },
  html: { type: String, select: false },
  status: { type: String, enum: ['queued', 'sending', 'sent', 'failed', 'not_configured'], default: 'queued' },
  attempts: { type: Number, default: 0 },
  nextAttemptAt: { type: Date, default: Date.now },
  lastError: String,
  sentAt: Date,
}, { timestamps: true });
schema.index({ status: 1, nextAttemptAt: 1 });
schema.index({ user: 1, createdAt: -1 });
export default mongoose.model('Notification', schema);
