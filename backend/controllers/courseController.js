import Course from '../models/Course.js';
import Exam from '../models/Exam.js';
import { recheckCourse } from '../services/enrollmentService.js';
import { videosWithoutLength } from '../services/lessonRules.js';
import { syncSearch } from '../services/search/index.js';
import { querySource } from '../services/tables/index.js';
import AppError, { notFound } from '../utils/AppError.js';
import { audit, reqCtx } from '../utils/audit.js';
import { background } from '../utils/background.js';
import { created, ok, paged } from '../utils/http.js';
import { tableQuery } from '../utils/query.js';
import { slugify } from '../utils/slug.js';

const PUBLIC = 'title slug summary description level durationHours certificateTypes';
export const publicList = async (_req, res) => ok(res, await Course.find({ isPublished: true, archivedAt: null }).select(PUBLIC).sort({ title: 1 }).lean());
export const publicDetail = async (req, res) => {
  const course = await Course.findOne({ slug: String(req.params.slug), isPublished: true, archivedAt: null }).select(`${PUBLIC} materials.title eligibility`).lean();
  if (!course) throw notFound('Course');
  const { attendance, completion } = course.eligibility;
  ok(res, { ...course, eligibility: { attendance, completion } });
};

export const list = async (req, res) => paged(res, await querySource('admin-courses', req, tableQuery(req.valid.query)));
export const detail = async (req, res) => {
  const course = await Course.findById(req.valid.params.id).lean();
  if (!course) throw notFound('Course');
  course.learning = { trackVideos: false, inOrder: false, readingTime: false, ...course.learning }; // older courses have none stored
  ok(res, { course, exams: await Exam.find({ course: course._id, archivedAt: null }).select('title isPublished').lean() });
};
async function assertExpertExam(courseId, data) {
  const exam = data.eligibility?.expert?.exam;
  if (exam && !(await Exam.exists({ _id: exam, course: courseId, archivedAt: null }))) throw new AppError(422, 'The expert exam must belong to this course');
}
function assertVideoLengths(course) {
  const missing = videosWithoutLength(course);
  if (missing.length) throw new AppError(422, `The length of this video is not known yet: ${missing.join(', ')}. Scroll to the lesson and wait until its preview shows the length, then save again. If the preview cannot play, use another link or turn off video tracking.`, { code: 'VIDEO_LENGTH' });
}
async function uniqueSlug(title) {
  const base = slugify(title);
  let slug = base;
  for (let i = 2; await Course.exists({ slug }); i += 1) slug = `${base}-${i}`;
  return slug;
}
export const create = async (req, res) => {
  const data = req.valid.body;
  if (data.eligibility.expert.exam) throw new AppError(422, 'Save the course first, then add its expert exam');
  assertVideoLengths(data);
  const course = await Course.create({ ...data, slug: await uniqueSlug(data.title) });
  await audit(reqCtx(req), 'course.created', 'Course', course._id, { summary: course.title });
  await syncSearch('courses', course._id);
  created(res, course, 'Course created');
};
export const update = async (req, res) => {
  const course = await Course.findById(req.valid.params.id);
  if (!course) throw notFound('Course');
  await assertExpertExam(course._id, req.valid.body);
  const before = course.toObject();
  course.set(req.valid.body);
  assertVideoLengths(course);
  await course.save();
  await syncSearch('courses', course._id);
  await audit(reqCtx(req), 'course.updated', 'Course', course._id, { summary: course.title, before: { eligibility: before.eligibility, learning: before.learning, isPublished: before.isPublished }, after: { eligibility: course.eligibility, learning: course.learning, isPublished: course.isPublished } });
  if (req.valid.body.eligibility || req.valid.body.materials || req.valid.body.learning) background('Eligibility re-check', () => recheckCourse(course._id));
  ok(res, course, 'Course saved');
};
const setArchived = (archivedAt, action, message) => async (req, res) => {
  const course = await Course.findByIdAndUpdate(req.valid.params.id, { archivedAt }, { returnDocument: 'after' });
  if (!course) throw notFound('Course');
  await audit(reqCtx(req), action, 'Course', course._id, { summary: course.title });
  await syncSearch('courses', course._id);
  ok(res, course, message);
};
export const archive = (req, res) => setArchived(new Date(), 'course.archived', 'Course archived')(req, res);
export const restore = (req, res) => setArchived(null, 'course.restored', 'Course restored')(req, res);
