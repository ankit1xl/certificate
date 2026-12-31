import Course from '../models/Course.js';
import Exam from '../models/Exam.js';
import Question from '../models/Question.js';
import { assertPublishable } from '../services/examService.js';
import { syncSearch } from '../services/search/index.js';
import { querySource } from '../services/tables/index.js';
import AppError, { notFound } from '../utils/AppError.js';
import { audit, reqCtx } from '../utils/audit.js';
import { created, ok, paged } from '../utils/http.js';
import { tableQuery } from '../utils/query.js';

const find = async (id) => { const e = await Exam.findOne({ _id: id, archivedAt: null }); if (!e) throw notFound('Exam'); return e; };

export const list = async (req, res) => paged(res, await querySource('admin-exams', req, tableQuery(req.valid.query)));
export const detail = async (req, res) => {
  const exam = await find(req.valid.params.id);
  await exam.populate('course', 'title');
  ok(res, { exam, questions: await Question.find({ exam: exam._id }).sort({ createdAt: 1 }).lean() });
};
export const questions = async (req, res) => paged(res, await querySource('admin-exam-questions', req, tableQuery(req.valid.query, { exam: req.valid.params.id })));
export const create = async (req, res) => {
  if (!(await Course.exists({ _id: req.valid.body.course, archivedAt: null }))) throw notFound('Course');
  const exam = await Exam.create({ ...req.valid.body, isPublished: false });
  await audit(reqCtx(req), 'exam.created', 'Exam', exam._id, { summary: exam.title });
  await syncSearch('exams', exam._id);
  created(res, exam, 'Exam created. Add questions, then publish it.');
};
export const update = async (req, res) => {
  const exam = await find(req.valid.params.id);
  exam.set(req.valid.body);
  if (exam.availableFrom && exam.availableTo && exam.availableTo <= exam.availableFrom) throw new AppError(422, 'The closing date must be after the opening date');
  if (exam.isPublished) await assertPublishable(exam);
  await exam.save();
  await audit(reqCtx(req), 'exam.updated', 'Exam', exam._id, { summary: exam.title });
  await syncSearch('exams', exam._id);
  ok(res, exam, 'Exam saved');
};
export const remove = async (req, res) => {
  const exam = await find(req.valid.params.id);
  if (await Course.exists({ 'eligibility.expert.exam': exam._id, archivedAt: null })) throw new AppError(409, 'This exam decides an expert certificate. Choose another exam in the course first.');
  exam.archivedAt = new Date();
  await exam.save();
  await audit(reqCtx(req), 'exam.archived', 'Exam', exam._id, { summary: exam.title });
  await syncSearch('exams', exam._id);
  ok(res, null, 'Exam deleted');
};
export const addQuestion = async (req, res) => { const exam = await find(req.valid.params.id); created(res, await Question.create({ ...req.valid.body, exam: exam._id }), 'Question added'); };
export const updateQuestion = async (req, res) => {
  const q = await Question.findByIdAndUpdate(req.valid.params.id, req.valid.body, { returnDocument: 'after', runValidators: true });
  if (!q) throw notFound('Question');
  ok(res, q, 'Question saved');
};
export const removeQuestion = async (req, res) => {
  const q = await Question.findById(req.valid.params.id);
  if (!q) throw notFound('Question');
  const exam = await Exam.findById(q.exam);
  if (exam?.isPublished && await Question.countDocuments({ exam: exam._id }) <= exam.questionCount) throw new AppError(409, `This published exam needs at least ${exam.questionCount} ${exam.questionCount === 1 ? 'question' : 'questions'}`);
  await q.deleteOne();
  ok(res, null, 'Question deleted');
};
export const results = async (req, res) => paged(res, await querySource('admin-exam-results', req, tableQuery(req.valid.query)));
