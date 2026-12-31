import mongoose from 'mongoose';
import { CERTIFICATE_TYPES } from '../utils/constants.js';

const schema = new mongoose.Schema({
  type: { type: String, enum: CERTIFICATE_TYPES, required: true, unique: true },
  layout: { type: String, enum: ['classic', 'modern', 'ornate'], required: true },
  title: { type: String, required: true, maxlength: 80 },
  preamble: { type: String, required: true, maxlength: 160 },
  body: { type: String, required: true, maxlength: 400 },
  primaryColor: { type: String, match: /^#[0-9a-f]{6}$/i, required: true },
  accentColor: { type: String, match: /^#[0-9a-f]{6}$/i, required: true },
  signatoryName: { type: String, maxlength: 120, default: '' },
  signatoryTitle: { type: String, maxlength: 120, default: '' },
  signatureKey: String,
}, { timestamps: true });
export default mongoose.model('CertificateTemplate', schema);
