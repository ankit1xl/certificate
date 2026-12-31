// featureos:global-header@1.0.0
import mongoose from 'mongoose';

const ids = [{ type: mongoose.ObjectId }];
const schema = new mongoose.Schema({
  source: { type: String, required: true }, // the provider that owns the row
  recordId: { type: mongoose.ObjectId, required: true },
  module: { type: String, required: true },
  type: { type: String, required: true },
  refId: { type: String, default: '' }, // the reference people know, e.g. ORD-7K2M...
  title: { type: String, required: true },
  sub: { type: String, default: '' },
  status: { type: String, default: '' },
  date: { type: Date, required: true },
  // Who may see the row outside staff. Staff access follows module permissions.
  partners: ids,
  students: ids,
  courses: ids,
  parent: mongoose.ObjectId, // the record whose page opens this one, when it has no page of its own
  refNorms: [String],
  titleNorm: { type: String, required: true },
  subNorm: { type: String, default: '' },
}, { timestamps: { createdAt: false, updatedAt: true } });
schema.index({ source: 1, recordId: 1 }, { unique: true });
schema.index({ module: 1, type: 1, status: 1 });
schema.index({ partners: 1, module: 1 });
schema.index({ students: 1, module: 1 });
export default mongoose.model('SearchDocument', schema);

/** One row per provider (the version that was indexed) and one for the nightly check. */
export const SearchState = mongoose.model('SearchState', new mongoose.Schema({
  _id: String, version: Number, day: String, completedAt: Date,
}));
