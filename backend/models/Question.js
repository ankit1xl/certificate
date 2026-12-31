import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  exam: { type: mongoose.ObjectId, ref: 'Exam', required: true, index: true },
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  options: {
    type: [{ type: String, trim: true, maxlength: 500 }],
    validate: [(v) => v.length >= 2 && v.length <= 6, 'A question needs 2 to 6 options'],
  },
  correctIndex: { type: Number, required: true, min: 0 },
  marks: { type: Number, min: 1, max: 100, default: 1 },
}, { timestamps: true });
export default mongoose.model('Question', schema);
