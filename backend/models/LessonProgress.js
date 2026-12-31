import mongoose from 'mongoose';

// What a student has proven for one lesson. Whether a lesson is finished is decided by enrollment.completedMaterials.
const schema = new mongoose.Schema({
  enrollment: { type: mongoose.ObjectId, ref: 'Enrollment', required: true },
  material: { type: mongoose.ObjectId, required: true },
  openedAt: Date,
  videoKey: String, // the video that ranges and durationSeconds belong to
  ranges: { type: [[Number]], default: [] }, // played parts in whole seconds, sorted and joined
  durationSeconds: Number, // as reported by the student's player; the lesson's own value comes first
  creditedAt: Date,
  quizPassedAt: Date,
  quizKey: String, // the questions that were passed
  quizAttempts: { type: Number, default: 0 },
  quizFailedAt: Date,
  doneAt: Date,
}, { timestamps: true, optimisticConcurrency: true });
schema.index({ enrollment: 1, material: 1 }, { unique: true });
export default mongoose.model('LessonProgress', schema);
