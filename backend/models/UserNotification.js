// featureos:global-header@1.0.0
import mongoose from 'mongoose';

// What the bell shows. The Notification model is the email outbox.
const schema = new mongoose.Schema({
  user: { type: mongoose.ObjectId, ref: 'User', required: true },
  kind: { type: String, required: true, maxlength: 60 },
  // Structured text, never HTML: [{ text: 'Asha Rao', bold: true }, { text: ' was enrolled' }]
  parts: [{ _id: false, text: { type: String, required: true, maxlength: 500 }, bold: { type: Boolean, default: false } }],
  href: { type: String, required: true, maxlength: 500 },
  readAt: { type: Date, default: null },
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ user: 1, readAt: 1 });
schema.index({ user: 1, createdAt: -1, _id: -1 });
export default mongoose.model('UserNotification', schema);
