import mongoose from 'mongoose';

// Questions are copied in, so later edits to the question bank never change a past result.
const schema = new mongoose.Schema({
  exam: { type: mongoose.ObjectId, ref: 'Exam', required: true },
  student: { type: mongoose.ObjectId, ref: 'Student', required: true },
  enrollment: { type: mongoose.ObjectId, ref: 'Enrollment', required: true },
  attemptNumber: { type: Number, required: true },
  passingPercent: { type: Number, required: true },
  questions: [{
    text: String, options: [String], correctIndex: Number, marks: Number,
    selectedIndex: { type: Number, default: null },
  }],
  startedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  submittedAt: Date,
  status: { type: String, enum: ['in_progress', 'submitted', 'auto_submitted'], default: 'in_progress' },
  score: Number,
  totalMarks: Number,
  percentage: Number,
  passed: Boolean,
}, { timestamps: true });
schema.index({ exam: 1, student: 1, attemptNumber: 1 }, { unique: true });
schema.index({ student: 1, createdAt: -1 });
schema.index({ status: 1, expiresAt: 1 });
schema.index({ submittedAt: -1 });
export default mongoose.model('ExamAttempt', schema);
