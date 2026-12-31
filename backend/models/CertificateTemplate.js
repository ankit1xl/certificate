import mongoose from 'mongoose';
import layouts from '../templates/certificates/layouts.js';
import { CERTIFICATE_TYPES } from '../utils/constants.js';

const schema = new mongoose.Schema({
  type: { type: String, enum: CERTIFICATE_TYPES, required: true, unique: true },
  layout: { type: String, enum: Object.keys(layouts), required: true },
  title: { type: String, required: true, maxlength: 80 },
  preamble: { type: String, required: true, maxlength: 160 },
  body: { type: String, required: true, maxlength: 400 },
  primaryColor: { type: String, match: /^#[0-9a-f]{6}$/i, required: true },
  accentColor: { type: String, match: /^#[0-9a-f]{6}$/i, required: true },
  paperColor: { type: String, match: /^#[0-9a-f]{6}$/i, default: '#ffffff' },
  extra: { type: String, maxlength: 300, default: '' },
  // Only what staff changed: { title: { x, y, w, size, color, ... } }. The standard places are in templates/certificates/elements.js.
  elements: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
  signatoryName: { type: String, maxlength: 120, default: '' },
  signatoryTitle: { type: String, maxlength: 120, default: '' },
  signatureKey: String,
  backgroundKey: String,
}, { timestamps: true });
export default mongoose.model('CertificateTemplate', schema);
