/* featureos:scheduled-reports-module@1.0.8 */
import mongoose from 'mongoose';

// What one person said about report emails from one sender: a partner, or the platform. It outlives every report,
// so a new report cannot mail somebody who stopped, and deleting one never forgets that they did.
const schema = new mongoose.Schema({
  scopeKey: { type: String, required: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  partner: { type: mongoose.ObjectId, ref: 'Partner', default: null },
  confirmedAt: Date,
  stoppedAt: Date,
  // The one confirmation email of this week. Only the hash of its link is kept.
  askedAt: Date,
  tokenHash: String,
  tokenExpiresAt: Date,
  /** Why the confirmation email did not leave, in plain words. */
  problem: String,
}, { timestamps: true });
schema.index({ scopeKey: 1, email: 1 }, { unique: true });
schema.index({ tokenHash: 1 }, { sparse: true });
export default mongoose.model('ReportAddress', schema);
