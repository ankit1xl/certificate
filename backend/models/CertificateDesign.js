import mongoose from 'mongoose';

// The look a certificate was issued with. Many certificates share one, and one is never changed: a new look is a new document.
const schema = new mongoose.Schema({
  hash: { type: String, required: true, unique: true },
  data: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
export default mongoose.model('CertificateDesign', schema);
