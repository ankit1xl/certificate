import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  pricing: { type: mongoose.ObjectId, ref: 'Pricing', required: true, index: true },
  version: { type: Number, required: true },
  change: { type: String, enum: ['created', 'updated', 'deleted'], required: true },
  snapshot: { type: Object, required: true },
  changedBy: { type: mongoose.ObjectId, ref: 'User' },
}, { timestamps: { createdAt: true, updatedAt: false } });
export default mongoose.model('PricingHistory', schema);
