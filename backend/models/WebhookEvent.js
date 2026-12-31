import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  type: String,
  processedAt: Date,
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 90 },
});
export default mongoose.model('WebhookEvent', schema);
