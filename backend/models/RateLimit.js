import mongoose from 'mongoose';

// Counters shared by every copy of the app on Vercel. The key holds a hash, never an IP address.
const schema = new mongoose.Schema({
  _id: String,
  hits: { type: Number, required: true },
  resetAt: { type: Date, required: true },
}, { versionKey: false });
schema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model('RateLimit', schema);
