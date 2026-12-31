import mongoose from 'mongoose';

const rowSchema = new mongoose.Schema({
  rowNumber: Number,
  name: String, email: String, phone: String, course: String, certificateType: String,
  courseId: mongoose.ObjectId,
  valid: Boolean,
  problems: [String],
  notes: [String],
}, { _id: false });

const schema = new mongoose.Schema({
  partner: { type: mongoose.ObjectId, ref: 'Partner', required: true },
  uploadedBy: { type: mongoose.ObjectId, ref: 'User' },
  originalName: { type: String, maxlength: 255 },
  fileSize: Number,
  fileHash: { type: String, required: true },
  status: { type: String, enum: ['preview', 'processing', 'confirmed', 'cancelled'], default: 'preview' },
  processingAt: Date,
  totalRows: Number, validRows: Number, invalidRows: Number,
  importedRows: { type: Number, default: 0 },
  rows: { type: [rowSchema], select: false },
  payment: { type: mongoose.ObjectId, ref: 'Payment' },
  confirmedAt: Date,
}, { timestamps: true });
schema.index({ partner: 1, createdAt: -1 });
schema.index({ partner: 1, fileHash: 1 }, {
  unique: true, partialFilterExpression: { status: { $in: ['processing', 'confirmed'] } },
});
export default mongoose.model('ExcelUpload', schema);
