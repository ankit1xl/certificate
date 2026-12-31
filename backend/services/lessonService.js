import Course from '../models/Course.js';
import Enrollment from '../models/Enrollment.js';
import LessonProgress from '../models/LessonProgress.js';
import AppError, { isDuplicateKey, notFound } from '../utils/AppError.js';
import { saveAndIssue } from './enrollmentService.js';
import { canUndo, creditWatch, finishesNow, gradeQuiz, lessonStates, QUIZ_WAIT_SECONDS, quizKey, quizPassed, retryIn, studentLesson } from './lessonRules.js';

const OPEN = { $in: ['active', 'completed'] };
const progressOf = async (enrollmentId) => new Map((await LessonProgress.find({ enrollment: enrollmentId }).lean()).map((p) => [String(p.material), p]));
const statesOf = (enrollment, course, progress) => lessonStates(course, new Set(enrollment.completedMaterials.map(String)), progress, new Date());

/** The lessons of a course as its student may see them. */
export async function studentLessons(enrollment, course) {
  const states = statesOf(enrollment, course, await progressOf(enrollment._id));
  return course.materials.map((m, i) => studentLesson(m, states[i]));
}

/** One lesson of the student's own enrollment. Anything else is "not found". */
async function load(studentId, { enrollmentId, materialId }) {
  const enrollment = await Enrollment.findOne({ _id: enrollmentId, student: studentId, status: OPEN });
  if (!enrollment) throw notFound('Course');
  const course = await Course.findById(enrollment.course);
  const index = course.materials.findIndex((m) => m._id.equals(materialId));
  if (index < 0) throw notFound('Material');
  const state = statesOf(enrollment, course, await progressOf(enrollment._id))[index];
  return { enrollment, course, index, material: course.materials[index].toObject(), state };
}
const assertUnlocked = ({ state }) => { if (state.locked) throw new AppError(409, state.open[0], { code: 'LESSON_LOCKED', details: state.open }); };

/** Applies `change` to the progress of a lesson. Of two simultaneous requests the second starts over from what the first saved. */
async function changeProgress({ enrollment, material }, change) {
  const key = { enrollment: enrollment._id, material: material._id };
  for (let i = 0; i < 10; i += 1) {
    const doc = await LessonProgress.findOne(key) ?? new LessonProgress(key);
    const result = change(doc, new Date());
    try {
      if (doc.isNew || doc.isModified()) await doc.save();
      return result;
    } catch (err) {
      if (err.name !== 'VersionError' && !isDuplicateKey(err)) throw err;
    }
  }
  throw new AppError(409, 'This lesson is being updated somewhere else. Try again.', { code: 'BUSY' });
}

/** Adds the lesson in one database step, so two lessons finished at the same moment both count. */
async function markDone({ enrollment, course, material }) {
  const key = { _id: enrollment._id, status: OPEN };
  await Enrollment.updateOne({ ...key, completedMaterials: { $ne: material._id } }, { $addToSet: { completedMaterials: material._id } });
  await LessonProgress.updateOne({ enrollment: enrollment._id, material: material._id, doneAt: null }, { doneAt: new Date() });
  const fresh = await Enrollment.findOne(key);
  if (!fresh) throw notFound('Course');
  return saveAndIssue(fresh, course);
}

/** Finishes the lesson when nothing is left to prove, then describes where the student stands. */
async function answer(lesson, extra) {
  const { course, index } = lesson;
  const progress = await progressOf(lesson.enrollment._id);
  let enrollment = await Enrollment.findById(lesson.enrollment._id);
  let states = statesOf(enrollment, course, progress);
  if (finishesNow(states[index])) {
    enrollment = await markDone(lesson);
    states = statesOf(enrollment, course, progress);
  }
  const next = states[index + 1];
  return {
    ...extra, state: states[index], progressPercent: enrollment.progressPercent, status: enrollment.status,
    nextUnlocked: states[index].done && next && !next.locked ? course.materials[index + 1]._id : null,
  };
}

/** The tick. Refused while something is still to be proven. */
export async function setMaterialDone(studentId, params, done) {
  const lesson = await load(studentId, params);
  const { state, course, material } = lesson;
  let enrollment;
  if (done) {
    assertUnlocked(lesson);
    if (state.open.length) throw new AppError(409, `This lesson is not finished yet. ${state.open.join('. ')}.`, { code: 'LESSON_NOT_READY', details: state.open });
    enrollment = await markDone(lesson);
  } else {
    if (state.done && !canUndo(material, course.learning)) throw new AppError(409, 'A finished lesson stays finished in this course', { code: 'LESSON_FINAL' });
    await Enrollment.updateOne({ _id: lesson.enrollment._id, status: OPEN }, { $pull: { completedMaterials: material._id } });
    await LessonProgress.updateOne({ enrollment: lesson.enrollment._id, material: material._id }, { $unset: { doneAt: 1 } });
    enrollment = await saveAndIssue(await Enrollment.findById(lesson.enrollment._id), course);
  }
  return answer(lesson, enrollment.toObject());
}

/** Starts the reading clock, once. */
export async function openLesson(studentId, params) {
  const lesson = await load(studentId, params);
  assertUnlocked(lesson);
  if (!lesson.state.done) await changeProgress(lesson, (p, now) => { p.openedAt ??= now; });
  return answer(lesson);
}

export async function reportWatch(studentId, params, report) {
  const lesson = await load(studentId, params);
  assertUnlocked(lesson);
  if (lesson.state.video && !lesson.state.done) {
    await changeProgress(lesson, (p, now) => {
      p.openedAt ??= now;
      const patch = creditWatch(lesson.material, p.toObject(), report, now);
      if (patch) p.set(patch);
    });
  }
  return answer(lesson);
}

export async function submitQuiz(studentId, params, answers) {
  const lesson = await load(studentId, params);
  assertUnlocked(lesson);
  const { quiz } = lesson.material;
  if (!quiz?.length) throw notFound('Quiz');
  const total = quiz.length;
  const result = await changeProgress(lesson, (p, now) => {
    if (quizPassed(lesson.material, p)) return { passed: true, correct: total, total, retryInSeconds: 0 };
    const wait = retryIn(p, now);
    if (wait) throw new AppError(409, `Wait ${wait} more ${wait === 1 ? 'second' : 'seconds'} before you try again`, { code: 'QUIZ_WAIT', details: { retryInSeconds: wait } });
    const correct = gradeQuiz(quiz, answers);
    if (correct === null) throw new AppError(422, 'Answer every question once', { code: 'VALIDATION', details: { answers: 'Answer every question once' } });
    const passed = correct === total;
    p.quizAttempts += 1;
    if (passed) { p.quizPassedAt = now; p.quizKey = quizKey(lesson.material); } else p.quizFailedAt = now;
    return { passed, correct, total, retryInSeconds: passed ? 0 : QUIZ_WAIT_SECONDS };
  });
  return answer(lesson, result);
}
