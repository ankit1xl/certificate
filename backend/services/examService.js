import crypto from 'node:crypto';
import env from '../config/env.js';
import Enrollment from '../models/Enrollment.js';
import Exam from '../models/Exam.js';
import ExamAttempt from '../models/ExamAttempt.js';
import Question from '../models/Question.js';
import Student from '../models/Student.js';
import AppError, { isDuplicateKey, notFound } from '../utils/AppError.js';
import { issueEligible } from './certificateService.js';
import { queueEmail } from './emailService.js';
import { b, notify } from './notifyService.js';
import { syncSearch } from './search/index.js';

const GRACE_MS = 5000; // covers network delay on the last answer

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Correct answers never leave the server. */
export function publicAttempt(a) {
  const base = {
    _id: a._id, exam: a.exam, attemptNumber: a.attemptNumber, status: a.status, startedAt: a.startedAt, expiresAt: a.expiresAt, submittedAt: a.submittedAt,
    score: a.score, totalMarks: a.totalMarks, percentage: a.percentage, passed: a.passed, passingPercent: a.passingPercent,
  };
  if (a.status !== 'in_progress') return base;
  return { ...base, serverNow: new Date(), questions: a.questions.map((q) => ({ _id: q._id, text: q.text, options: q.options, marks: q.marks, selectedIndex: q.selectedIndex })) };
}

async function finalize(attempt, status) {
  const totalMarks = attempt.questions.reduce((s, q) => s + q.marks, 0);
  const score = attempt.questions.reduce((s, q) => s + (q.selectedIndex === q.correctIndex ? q.marks : 0), 0);
  const percentage = Math.round((score / totalMarks) * 10000) / 100;
  const done = await ExamAttempt.findOneAndUpdate(
    { _id: attempt._id, status: 'in_progress' },
    { status, score, totalMarks, percentage, passed: percentage >= attempt.passingPercent, submittedAt: new Date(Math.min(Date.now(), attempt.expiresAt.getTime())) },
    { returnDocument: 'after' },
  );
  if (!done) return ExamAttempt.findById(attempt._id);
  await syncSearch('results', done._id);
  const [exam, student] = await Promise.all([Exam.findById(done.exam), Student.findById(done.student)]);
  await queueEmail({ user: student.user, to: student.email, template: 'examCompleted', data: { name: student.name, exam: exam.title, percentage, passed: done.passed, url: `${env.APP_URL}/student/results` } });
  await notify({ userId: student.user, kind: 'exam_result', parts: [done.passed ? 'You passed ' : 'You did not pass ', b(exam.title), ` with ${percentage}%`], href: '/student/results' });
  if (done.passed) await issueEligible(done.enrollment);
  return done;
}
export async function submitExpired(filter = {}) {
  const expired = await ExamAttempt.find({ ...filter, status: 'in_progress', expiresAt: { $lt: new Date(Date.now() - GRACE_MS) } }).limit(100);
  for (const a of expired) await finalize(a, 'auto_submitted');
}

function blockedReason(exam, enrollment, used) {
  const now = new Date();
  if (exam.availableFrom && exam.availableFrom > now) return 'not_open_yet';
  if (exam.availableTo && exam.availableTo < now) return 'closed';
  if (exam.requiresCompletion && enrollment.status !== 'completed') return 'course_incomplete';
  if (used >= exam.maxAttempts) return 'no_attempts_left';
  return null;
}
const BLOCKED = {
  not_open_yet: 'This exam is not open yet', closed: 'This exam has closed',
  course_incomplete: 'Complete the course before taking this exam', no_attempts_left: 'You have used all your attempts',
};

export async function listExams(studentId) {
  await submitExpired({ student: studentId });
  const enrollments = await Enrollment.find({ student: studentId, status: { $in: ['active', 'completed'] } }).lean();
  const byCourse = new Map(enrollments.map((e) => [String(e.course), e]));
  const [exams, attempts] = await Promise.all([
    Exam.find({ course: { $in: enrollments.map((e) => e.course) }, isPublished: true, archivedAt: null }).populate('course', 'title').sort({ createdAt: 1 }).lean(),
    ExamAttempt.find({ student: studentId }).select('-questions').lean(),
  ]);
  return exams.map((exam) => {
    const own = attempts.filter((a) => String(a.exam) === String(exam._id));
    const active = own.find((a) => a.status === 'in_progress');
    return {
      ...exam, attemptsUsed: own.length, activeAttempt: active?._id ?? null, passed: own.some((a) => a.passed),
      bestPercentage: own.some((a) => a.percentage != null) ? Math.max(...own.map((a) => a.percentage ?? 0)) : null,
      blocked: active ? null : blockedReason(exam, byCourse.get(String(exam.course._id)), own.length),
    };
  });
}

export async function startExam(studentId, examId) {
  await submitExpired({ student: studentId, exam: examId });
  // Counted before looking for an open attempt: a double click then either finds that attempt or collides on its number.
  const used = await ExamAttempt.countDocuments({ exam: examId, student: studentId });
  const active = await ExamAttempt.findOne({ exam: examId, student: studentId, status: 'in_progress' });
  if (active) return active;
  const exam = await Exam.findOne({ _id: examId, isPublished: true, archivedAt: null });
  const enrollment = exam && await Enrollment.findOne({ student: studentId, course: exam.course, status: { $in: ['active', 'completed'] } });
  if (!enrollment) throw notFound('Exam');
  const reason = blockedReason(exam, enrollment, used);
  if (reason) throw new AppError(409, BLOCKED[reason], { code: reason.toUpperCase() });
  const pool = await Question.find({ exam: examId }).lean();
  if (pool.length < exam.questionCount) throw new AppError(409, 'This exam is not ready yet. Contact support.');
  const startedAt = new Date();
  try {
    return await ExamAttempt.create({
      exam: examId, student: studentId, enrollment: enrollment._id, attemptNumber: used + 1, passingPercent: exam.passingPercent,
      questions: shuffle(pool).slice(0, exam.questionCount).map(({ text, options, correctIndex, marks }) => ({ text, options, correctIndex, marks })),
      startedAt, expiresAt: new Date(startedAt.getTime() + exam.durationMinutes * 60_000),
    });
  } catch (err) {
    // Double click: the unique attempt number lets only one through.
    if (isDuplicateKey(err)) return ExamAttempt.findOne({ exam: examId, student: studentId, status: 'in_progress' });
    throw err;
  }
}
export async function getAttempt(studentId, id) {
  await submitExpired({ _id: id, student: studentId });
  const attempt = await ExamAttempt.findOne({ _id: id, student: studentId }).populate('exam', 'title instructions durationMinutes');
  if (!attempt) throw notFound('Attempt');
  return attempt;
}
export async function saveAnswer(studentId, id, { questionId, selectedIndex }) {
  const res = await ExamAttempt.updateOne(
    { _id: id, student: studentId, status: 'in_progress', expiresAt: { $gt: new Date(Date.now() - GRACE_MS) }, 'questions._id': questionId },
    { 'questions.$.selectedIndex': selectedIndex },
  );
  if (!res.matchedCount) throw new AppError(409, 'This exam has already ended', { code: 'EXAM_ENDED' });
}
export async function submitAttempt(studentId, id) {
  const attempt = await ExamAttempt.findOne({ _id: id, student: studentId });
  if (!attempt) throw notFound('Attempt');
  if (attempt.status !== 'in_progress') return attempt;
  return finalize(attempt, attempt.expiresAt < new Date() ? 'auto_submitted' : 'submitted');
}
export async function assertPublishable(exam) {
  const count = await Question.countDocuments({ exam: exam._id });
  if (count < exam.questionCount) throw new AppError(422, `Add at least ${exam.questionCount} ${exam.questionCount === 1 ? 'question' : 'questions'} before publishing (${count} so far)`);
}
