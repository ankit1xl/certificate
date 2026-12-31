import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: { type: String, default: 'main' },
  organizationName: { type: String, default: 'Certification Platform', maxlength: 160 },
  supportEmail: { type: String, default: '' },
  supportPhone: { type: String, default: '' },
  leadNotificationEmail: { type: String, default: '' },
  allowStudentRegistration: { type: Boolean, default: false },
  autoIssueCertificates: { type: Boolean, default: true },
  logoKey: String,
  faviconKey: String,
  // Percent of the normal size, on the website and on certificates.
  logoScale: { type: Number, default: 100, min: 50, max: 150 },
  // Texts of /privacy, /terms and /refunds. See services/legalService.js.
  legal: Object.fromEntries(['privacy', 'terms', 'refunds'].map((key) => [key, { text: { type: String, maxlength: 40_000 }, published: { type: Boolean, default: false }, updatedAt: Date }])),
  certificateLogoScale: { type: Number, default: 100, min: 50, max: 140 },
}, { timestamps: true });
schema.statics.current = function current() {
  return this.findOneAndUpdate({ _id: 'main' }, {}, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
};
export default mongoose.model('Setting', schema);
