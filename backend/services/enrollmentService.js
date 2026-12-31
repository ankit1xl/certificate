import Course from '../models/Course.js';
import Enrollment from '../models/Enrollment.js';
import LessonProgress from '../models/LessonProgress.js';
import Student from '../models/Student.js';
import AppError, { notFound } from '../utils/AppError.js';
import { audit } from '../utils/audit.js';
import env from '../config/env.js';
import { issueEligible } from './certificateService.js';
import { queueEmail } from './emailService.js';
import { finishable, requirements } from './lessonRules.js';
import { b, notify } from './notifyService.js';

const percent = (part, whole) => (whole ? Math.min(100, Math.round((part / whole) * 100)) : 0);

/** Admin assignment grants access directly, without a partner payment. */
export async function assignCourse({ studentId, courseId, certificateTypes }, ctx) {
  const [student, course] = await Promise.all([Student.findOne({ _id: studentId, deletedAt: null }), Course.findOne({ _id: courseId, archivedAt: null })]);
  if (!student) throw notFound('Student');
  if (!course) throw notFound('Course');
  const wrong = certificateTypes.filter((t) => !course.certificateTypes.includes(t));
  if (wrong.length) throw new AppError(422, `${course.title} does not offer: ${wrong.join(', ')}`);
  let enrollment = await Enrollment.findOne({ student: studentId, course: courseId });
  const isNew = !enrollment;
  enrollment ??= new Enrollment({ student: studentId, course: courseId, source: 'admin', status: 'active' });
  for (const type of certificateTypes) {
    const current = enrollment.entitlement(type);
    if (current?.status === 'pending') throw new AppError(409, `The ${type} certificate is waiting for a partner payment`);
    if (current) Object.assign(current, { status: 'active', activatedAt: current.activatedAt ?? new Date() });
    else enrollment.entitlements.push({ certificateType: type, status: 'active', activatedAt: new Date() });
  }
  if (['cancelled', 'pending_payment'].includes(enrollment.status)) enrollment.status = enrollment.completedAt ? 'completed' : 'active';
  await enrollment.save();
  await audit(ctx, 'enrollment.assigned', 'Enrollment', enrollment._id, { summary: `${student.name} in ${course.title}` });
  if (isNew) {
    await queueEmail({ user: student.user, to: student.email, template: 'courseEnrolled', data: { name: student.name, course: course.title, url: `${env.APP_URL}/student/courses` } });
    await notify({ userId: student.user, actorId: ctx?.user?._id, kind: 'enrollment_assigned', parts: ['You were enrolled in ', b(course.title)], href: `/student/courses/${enrollment._id}` });
  }
  await issueEligible(enrollment._id);
  return enrollment;
}

/**
 * Saves what was changed, brings progress and status in line with the finished lessons, and issues what has been earned.
 * Progress is only written while the finished lessons are still the ones it was counted from, so simultaneous requests cannot leave an old figure behind.
 */
export async function saveAndIssue(enrollment, course) {
  await enrollment.save();
  const { requiredProgressPercent } = course.eligibility.completion;
  for (;;) {
    const e = await Enrollment.findById(enrollment._id).lean();
    if (!e) throw notFound('Enrollment');
    const ids = new Set(e.completedMaterials?.map(String));
    const progressPercent = percent(course.materials.filter((m) => ids.has(String(m._id))).length, course.materials.length);
    const done = e.markedCompleteBy || (course.materials.length > 0 && progressPercent >= requiredProgressPercent);
    const change = { ...(progressPercent !== e.progressPercent && { progressPercent }), ...(done && e.status === 'active' && { status: 'completed', completedAt: new Date() }) };
    if (!Object.keys(change).length) break;
    const { matchedCount } = await Enrollment.updateOne({ _id: e._id, status: e.status, completedMaterials: e.completedMaterials ?? { $exists: false } }, { $set: change });
    if (matchedCount) break;
  }
  await issueEligible(enrollment._id);
  return Enrollment.findById(enrollment._id);
}

export async function updateEnrollment(id, { sessionsAttended, markComplete, cancel }, ctx) {
  const enrollment = await Enrollment.findById(id);
  if (!enrollment) throw notFound('Enrollment');
  const course = await Course.findById(enrollment.course);
  if (cancel) {
    if (enrollment.entitlements.some((e) => e.status === 'pending')) throw new AppError(409, 'Cancel the pending payment for this enrollment first');
    enrollment.status = 'cancelled';
    await enrollment.save();
    await audit(ctx, 'enrollment.cancelled', 'Enrollment', id);
    return enrollment;
  }
  if (!['active', 'completed'].includes(enrollment.status)) throw new AppError(409, 'This enrollment is not active');
  if (sessionsAttended !== undefined) {
    const total = course.eligibility.attendance.totalSessions;
    if (sessionsAttended > total) throw new AppError(422, `This course has ${total} sessions`);
    enrollment.set({ sessionsAttended, attendancePercent: percent(sessionsAttended, total) });
  }
  if (markComplete) enrollment.markedCompleteBy = ctx.user._id;
  const saved = await saveAndIssue(enrollment, course);
  await audit(ctx, 'enrollment.updated', 'Enrollment', id, { summary: markComplete ? 'Marked complete' : `Attendance: ${sessionsAttended} sessions` });
  return saved;
}

/** Re-checks everyone in a course after its rules change (more sessions, lower threshold, new expert exam, other lessons). */
export async function recheckCourse(courseId) {
  const course = await Course.findById(courseId);
  const provable = course.materials.some((m) => requirements(m, course.learning).auto);
  for await (const e of Enrollment.find({ course: courseId, status: { $in: ['active', 'completed'] } }).cursor()) {
    // Someone may already have proven all that is now asked for, for example after a quiz was removed.
    if (provable) {
      const progress = new Map((await LessonProgress.find({ enrollment: e._id }).lean()).map((p) => [String(p.material), p]));
      const ids = finishable(course, new Set(e.completedMaterials.map(String)), progress, new Date());
      if (ids.length) {
        await Enrollment.updateOne({ _id: e._id }, { $addToSet: { completedMaterials: { $each: ids } } });
        await LessonProgress.updateMany({ enrollment: e._id, material: { $in: ids }, doneAt: null }, { doneAt: new Date() });
      }
    }
    e.attendancePercent = percent(e.sessionsAttended, course.eligibility.attendance.totalSessions);
    await saveAndIssue(e, course);
  }
}
