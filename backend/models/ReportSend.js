/* featureos:scheduled-reports-module@1.0.8 */
import mongoose from 'mongoose';

const id = mongoose.ObjectId;
const file = { _id: false, name: String, size: Number, key: String };
// One document is one email send. It outlives its report, so names are copied in.
const schema = new mongoose.Schema({
  report: { type: id, ref: 'ScheduledReport', required: true },
  reportName: { type: String, required: true },
  partner: { type: id, ref: 'Partner', default: null },
  owner: { type: id, ref: 'User' },
  ownerName: String,
  sections: [String],
  // The rights the summary pages were made with. Only somebody who holds them all may open the stored files.
  needs: [String],
  kind: { type: String, enum: ['scheduled', 'manual'], required: true },
  // Identifies the slot and period. The unique index below is what stops a second email for the same period.
  periodKey: { type: String, required: true },
  period: { from: Date, to: Date, label: String },
  subject: { type: String, default: '' },
  status: { type: String, enum: ['sending', 'sent', 'partial', 'failed', 'skipped', 'not_configured', 'stopped'], default: 'sending' },
  reason: String,
  late: { type: Boolean, default: false },
  scheduledFor: Date,
  leaseUntil: Date,
  recipients: [{
    _id: false, email: String, tokenHash: String, at: Date,
    // `problem` is a plain sentence for everybody; `error` is the mail server's own words, for staff only.
    problem: String, error: String,
    status: { type: String, enum: ['pending', 'sending', 'sent', 'failed', 'stopped', 'waiting', 'not_configured'], default: 'pending' },
  }],
  files: { pdf: file, xlsx: file },
  /** When the clean-up job was here. The row stays; its files are gone. */
  filesRemovedAt: Date,
  // What the shared page shows: figures and their explanations exactly as they were sent.
  snapshot: { type: Object, select: false },
  finishedAt: Date,
}, { timestamps: true });
schema.index({ report: 1, periodKey: 1 }, { unique: true, partialFilterExpression: { kind: 'scheduled' } });
schema.index({ 'recipients.tokenHash': 1 });
schema.index({ status: 1, leaseUntil: 1 });
schema.index({ partner: 1, createdAt: -1 });
schema.index({ filesRemovedAt: 1, createdAt: 1 });
schema.index({ report: 1, createdAt: -1 });
export default mongoose.model('ReportSend', schema);
