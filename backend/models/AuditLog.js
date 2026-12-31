import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  actor: { type: mongoose.ObjectId, ref: 'User' },
  actorName: String,
  actorRole: String,
  action: { type: String, required: true },
  entityType: { type: String, required: true },
  entityId: { type: String, required: true },
  summary: String,
  before: Object,
  after: Object,
  ip: String,
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ entityType: 1, entityId: 1, createdAt: -1 });
schema.index({ actor: 1, createdAt: -1 });
schema.index({ createdAt: -1 });
export default mongoose.model('AuditLog', schema);
