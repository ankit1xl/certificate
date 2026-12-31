/* featureos:scheduled-reports-module@1.0.8 */
import mongoose from 'mongoose';

// Daily counters shared by every copy of the server. The key is sender, kind and day.
const schema = new mongoose.Schema({
  _id: String,
  used: { type: Number, required: true },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model('ReportQuota', schema);
