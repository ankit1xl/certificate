/* featureos:scheduled-reports-module@1.0.8 */
import mongoose from 'mongoose';

const id = mongoose.ObjectId;
const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  // Names are unique within one scope: the platform's reports, or one partner's.
  nameKey: { type: String, required: true },
  scopeKey: { type: String, required: true },
  partner: { type: id, ref: 'Partner', default: null },
  owner: { type: id, ref: 'User', required: true },
  ownerName: String,
  state: { type: String, enum: ['on', 'off'], default: 'off' },
  blockedReason: String,
  about: {
    mode: { type: String, enum: ['all', 'chosen'], default: 'all' },
    partners: [{ type: id, ref: 'Partner' }],
    people: [{ type: id, ref: 'Student' }],
    // Partners whose people were picked. Kept so an emptied pick never widens to everyone.
    pickedFor: [{ type: id, ref: 'Partner' }],
  },
  sections: [String],
  rowLimits: { type: Object, default: {} },
  loginHistory: { type: Object, default: null },
  recipients: [String],
  // Old answers only. They move to ReportAddress, which holds for every report of the same sender.
  stopped: [{ _id: false, email: String, at: Date }],
  schedule: {
    every: { type: String, enum: ['daily', 'weekly', 'monthly'], required: true },
    days: [Number], dayOfMonth: { type: mongoose.Schema.Types.Mixed, default: 1 }, time: String, timezone: String,
  },
  subject: { type: String, default: '' },
  note: { type: String, default: '' },
  formats: { pdf: Boolean, xlsx: Boolean },
  skipWhenEmpty: { type: Boolean, default: false },
  nextRunAt: Date,
  busyUntil: Date,
  lastSend: { type: id, ref: 'ReportSend' },
  // A partner's reports hold numbered places, so two requests at once cannot both take the last one.
  slot: Number,
}, { timestamps: true, minimize: false });
schema.index({ scopeKey: 1, nameKey: 1 }, { unique: true });
schema.index({ partner: 1, slot: 1 }, { unique: true, partialFilterExpression: { slot: { $type: 'number' } } });
schema.index({ state: 1, nextRunAt: 1 });
export default mongoose.model('ScheduledReport', schema);
