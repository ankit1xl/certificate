import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  course: { type: mongoose.ObjectId, ref: 'Course', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  instructions: { type: String, maxlength: 5000 },
  passingPercent: { type: Number, min: 1, max: 100, required: true },
  questionCount: { type: Number, min: 1, max: 500, required: true },
  durationMinutes: { type: Number, min: 1, max: 600, required: true },
  maxAttempts: { type: Number, min: 1, max: 100, required: true },
  requiresCompletion: { type: Boolean, default: false },
  availableFrom: Date,
  availableTo: Date,
  isPublished: { type: Boolean, default: false },
  archivedAt: Date,
}, { timestamps: true });
export default mongoose.model('Exam', schema);
