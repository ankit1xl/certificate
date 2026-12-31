import Certificate from '../models/Certificate.js';
import Enrollment from '../models/Enrollment.js';
import ExamAttempt from '../models/ExamAttempt.js';
import Notification from '../models/Notification.js';
import Payment from '../models/Payment.js';
import Student from '../models/Student.js';
import * as accounts from '../services/accountService.js';
import { unmetConditions, withSharing } from '../services/certificateService.js';
import * as enrollments from '../services/enrollmentService.js';
import * as exams from '../services/examService.js';
import * as lessons from '../services/lessonService.js';
import { syncSearch } from '../services/search/index.js';
import { queryAll, querySource } from '../services/tables/index.js';
import { validate } from '../middleware/validationMiddleware.js';
import { notFound } from '../utils/AppError.js';
import { reqCtx } from '../utils/audit.js';
import { created, ok, paged } from '../utils/http.js';
import { tableQuery } from '../utils/query.js';
import { admin as v } from '../validators/index.js';

// ---- student portal: every query is scoped to req.student ----
const OPEN = { $in: ['active', 'completed'] };
export const profile = (req, res) => ok(res, req.student);
export const updateProfile = async (req, res) => {
  req.student.set(req.valid.body);
  await req.student.save();
  await syncSearch('students', req.student._id);
  ok(res, req.student, 'Profile saved');
};
const myCertificates = async (id) => (await Certificate.find({ student: id, $or: [{ isCurrent: true }, { status: 'valid' }] }).select('-fileKey -issuedBy').sort({ issueDate: -1 }).lean()).map(withSharing);
const myCourses = (id) => Enrollment.find({ student: id, status: OPEN }).populate('course', 'title summary level durationHours certificateTypes').sort({ updatedAt: -1 }).lean();

export const dashboard = async (req, res) => {
  const id = req.student._id;
  const [courses, certificates, examList, results, activity] = await Promise.all([
    myCourses(id), myCertificates(id), exams.listExams(id),
    ExamAttempt.find({ student: id, status: { $ne: 'in_progress' } }).select('-questions').populate('exam', 'title').sort({ submittedAt: -1 }).limit(5).lean(),
    Notification.find({ user: req.user._id }).select('subject template createdAt').sort({ createdAt: -1 }).limit(8).lean(),
  ]);
  ok(res, { profile: req.student, courses, certificates, pendingExams: examList.filter((e) => !e.passed && !e.blocked), results, activity });
};
export const courses = async (req, res) => ok(res, await myCourses(req.student._id));
export const courseDetail = async (req, res) => {
  const enrollment = await Enrollment.findOne({ _id: req.valid.params.id, student: req.student._id, status: OPEN }).populate('course', '-assignedPartners -partnerAccess');
  if (!enrollment) throw notFound('Course');
  const materials = await lessons.studentLessons(enrollment, enrollment.course);
  const certificates = await Certificate.find({ enrollment: enrollment._id, isCurrent: true }).select('type status').lean();
  const goals = await Promise.all(enrollment.entitlements.map(async ({ certificateType: type }) => {
    const certificate = certificates.find((c) => c.type === type);
    return { type, issued: Boolean(certificate), status: certificate?.status, unmet: certificate ? [] : await unmetConditions(enrollment, enrollment.course, type) };
  }));
  // The stored lessons hold the quiz answers, so they are always replaced by what the student may see.
  const own = enrollment.toObject();
  ok(res, { enrollment: { ...own, course: { ...own.course, materials } }, goals });
};
const onLesson = (work) => async (req, res) => ok(res, await work(req.student._id, req.valid.params, req.valid.body));
export const setMaterial = onLesson((student, params, { done }) => lessons.setMaterialDone(student, params, done));
export const openLesson = onLesson(lessons.openLesson);
export const watchLesson = onLesson(lessons.reportWatch);
export const answerQuiz = onLesson((student, params, { answers }) => lessons.submitQuiz(student, params, answers));
export const examList = async (req, res) => ok(res, await exams.listExams(req.student._id));
export const startExam = async (req, res) => ok(res, exams.publicAttempt(await exams.startExam(req.student._id, req.valid.params.id)));
export const attempt = async (req, res) => ok(res, exams.publicAttempt(await exams.getAttempt(req.student._id, req.valid.params.id)));
export const answer = async (req, res) => { await exams.saveAnswer(req.student._id, req.valid.params.id, req.valid.body); ok(res, null); };
export const submit = async (req, res) => ok(res, exams.publicAttempt(await exams.submitAttempt(req.student._id, req.valid.params.id)));
// These two return the whole list unless a page is asked for.
const ownList = (key) => [validate(v.wholeList), async (req, res) => paged(res, await (req.valid.query.limit ? querySource : queryAll)(key, req, tableQuery(req.valid.query)))];
export const results = ownList('student-results');
export const certificates = ownList('student-certificates');

// ---- admin ----
export const list = async (req, res) => paged(res, await querySource('admin-students', req, tableQuery(req.valid.query)));
export const detail = async (req, res) => {
  const student = await Student.findOne({ _id: req.valid.params.id, deletedAt: null }).lean();
  if (!student) throw notFound('Student');
  const enrolled = await Enrollment.find({ student: student._id }).populate('course', 'title eligibility certificateTypes').populate('partner', 'organizationName').sort({ createdAt: -1 }).lean();
  const [certificates, attempts, payments] = await Promise.all([
    Certificate.find({ student: student._id }).sort({ issueDate: -1 }).lean(),
    ExamAttempt.find({ student: student._id }).select('-questions').populate('exam', 'title').sort({ createdAt: -1 }).lean(),
    Payment.find({ 'items.enrollment': { $in: enrolled.map((e) => e._id) } }).select('orderRef amount refundedAmount currency status method createdAt paidAt').sort({ createdAt: -1 }).lean(),
  ]);
  ok(res, { student, enrollments: enrolled, certificates, attempts, payments });
};
export const create = async (req, res) => created(res, await accounts.createStudent(req.valid.body, 'admin', reqCtx(req)), 'Student created. An email with a password link was queued.');
export const update = async (req, res) => ok(res, await accounts.updateStudent(req.valid.params.id, req.valid.body, reqCtx(req)), 'Student saved');
export const remove = async (req, res) => { await accounts.deleteStudent(req.valid.params.id, reqCtx(req)); ok(res, null, 'Student deleted'); };
export const assign = async (req, res) => created(res, await enrollments.assignCourse({ studentId: req.valid.params.id, ...req.valid.body }, reqCtx(req)), 'Course assigned');
export const enrollmentList = async (req, res) => paged(res, await querySource('admin-enrollments', req, tableQuery(req.valid.query)));
export const updateEnrollment = async (req, res) => ok(res, await enrollments.updateEnrollment(req.valid.params.id, req.valid.body, reqCtx(req)), 'Enrollment saved');
