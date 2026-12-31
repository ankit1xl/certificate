import mongoose from 'mongoose';
import { CERTIFICATE_TYPES, PAYMENT_STATUSES } from '../utils/constants.js';

// All amounts are integer minor units (paise).
const amount = { type: Number, min: 0, validate: Number.isInteger };
const schema = new mongoose.Schema({
  orderRef: { type: String, required: true, unique: true },
  purpose: { type: String, enum: ['student_upload', 'partner_registration'], required: true },
  partner: { type: mongoose.ObjectId, ref: 'Partner', required: true },
  upload: { type: mongoose.ObjectId, ref: 'ExcelUpload' },
  items: [{
    _id: false,
    enrollment: { type: mongoose.ObjectId, ref: 'Enrollment' },
    certificateType: { type: String, enum: CERTIFICATE_TYPES },
  }],
  // Full price breakdown at order time. Later price changes never touch it.
  pricingSnapshot: { type: Object, required: true },
  currency: { type: String, default: 'INR' },
  amount: { ...amount, required: true },
  refundedAmount: { ...amount, default: 0 },
  status: { type: String, enum: PAYMENT_STATUSES, default: 'pending', index: true },
  method: { type: String, enum: ['razorpay', 'offline', 'free'] },
  gatewayOrderId: String,
  gatewayPaymentId: String,
  offlineReference: { type: String, maxlength: 200 },
  failureReason: { type: String, maxlength: 500 },
  needsReview: { type: String, maxlength: 500 },
  paidAt: Date,
  // Set after enrollments are activated; paid-but-unfulfilled payments are retried by the background worker.
  fulfilledAt: Date,
  // How far fulfilling got, and until when one process has it to itself.
  fulfilledCount: Number,
  leaseUntil: Date,
  refunds: [{
    key: String, amount, reason: String, gatewayRefundId: String, by: { type: mongoose.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  }],
}, { timestamps: true });
const present = (f) => ({ unique: true, partialFilterExpression: { [f]: { $type: 'string' } } });
schema.index({ gatewayOrderId: 1 }, present('gatewayOrderId'));
schema.index({ gatewayPaymentId: 1 }, present('gatewayPaymentId'));
schema.index({ upload: 1 }, { unique: true, partialFilterExpression: { upload: { $type: 'objectId' } } });
schema.index({ partner: 1, purpose: 1 }, { unique: true, partialFilterExpression: { purpose: 'partner_registration' } });
schema.index({ partner: 1, createdAt: -1 });
export default mongoose.model('Payment', schema);
