import { z } from 'zod';
import { LONGEST_VIDEO, MAX_REPORT_RANGES } from '../services/lessonRules.js';
import { CERTIFICATE_TYPES, ENQUIRY_TYPES, LEAD_PRIORITIES, LEAD_STATUSES, PARTNER_STATUSES, PAYMENT_STATUSES, PERMISSIONS, PRICING_KINDS } from '../utils/constants.js';
import { KEYS, PAGE, QR_MIN, REQUIRED, standard } from '../templates/certificates/elements.js';
import layouts from '../templates/certificates/layouts.js';
import * as c from './common.js';
import { COUNTRIES, DOCUMENT_KEYS } from '../services/partnerDocuments.js';

const type = z.enum(CERTIFICATE_TYPES);
const percent = z.coerce.number().min(0).max(100);
const reason = z.object({ reason: c.text(500, 'Reason') });
const gst = z.union([z.literal(''), z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, 'Enter a valid 15-character GST number')]).optional();

export const auth = {
  login: { body: z.object({ email: c.email, password: z.string().min(1, 'Password is required').max(200) }) },
  register: { body: z.object({ name: c.text(120, 'Name'), email: c.email, phone: c.optPhone }) },
  forgot: { body: z.object({ email: c.email }) },
  reset: { body: z.object({ token: z.string().min(20).max(200), password: c.password }) },
  change: { body: z.object({ currentPassword: z.string().min(1, 'Current password is required').max(200), password: c.password }) },
};

const country = z.string({ error: 'Choose a country' }).refine((v) => COUNTRIES.some((x) => x.code === v), 'Choose a country from the list');
const partnerFields = {
  organizationName: c.text(160, 'Organization name'), contactPerson: c.text(120, 'Contact person'), phone: c.phone,
  address: c.text(400, 'Address'), organizationType: c.text(80, 'Organization type'), gstNumber: gst,
};
export const partner = {
  register: { body: z.object({ ...partnerFields, country, email: c.email, password: c.password }) },
  document: { params: z.object({ id: c.id, key: z.enum(DOCUMENT_KEYS) }) },
  profile: { body: z.object(partnerFields).omit({ organizationName: true }).partial() },
  adminUpdate: { ...c.idParam, body: z.object({ ...partnerFields, country }).partial() },
  status: { ...c.idParam, body: z.object({ status: z.enum(['active', 'rejected', 'inactive']), reason: c.optText(500) }) },
  list: { query: c.listQuery({ status: z.enum(PARTNER_STATUSES).optional() }) },
};
const lesson = { params: z.object({ enrollmentId: c.id, materialId: c.id }) };
export const student = {
  create: { body: z.object({ name: c.text(120, 'Name'), email: c.email, phone: c.optPhone, address: c.optText(400) }) },
  update: { ...c.idParam, body: z.object({ name: c.text(120, 'Name'), phone: c.optPhone, address: c.optText(400), isActive: z.boolean() }).partial() },
  profile: { body: z.object({ phone: c.optPhone, address: c.optText(400) }) },
  list: { query: c.listQuery({ status: z.enum(['active', 'inactive']).optional(), course: c.id.optional(), partner: c.id.optional(), source: z.enum(['admin', 'partner', 'self']).optional() }) },
  assign: { ...c.idParam, body: z.object({ courseId: c.id, certificateTypes: z.array(type).max(3).default([]) }) },
  lesson,
  material: { ...lesson, body: z.object({ done: z.boolean() }) },
  watch: { ...lesson, body: z.object({ ranges: z.array(z.tuple([z.number(), z.number()])).max(MAX_REPORT_RANGES), durationSeconds: z.number().nullish() }) },
  quiz: { ...lesson, body: z.object({ answers: z.array(z.object({ question: c.id, option: z.number().int().min(0).max(5) })).min(1).max(5) }) },
};
export const enrollment = {
  list: { query: c.listQuery({ course: c.id.optional(), student: c.id.optional(), partner: c.id.optional(), status: z.enum(['pending_payment', 'active', 'completed', 'cancelled']).optional() }) },
  update: {
    ...c.idParam,
    body: z.object({ sessionsAttended: z.coerce.number().int().min(0).optional(), markComplete: z.literal(true).optional(), cancel: z.literal(true).optional() })
      .refine((v) => Object.values(v).some((x) => x !== undefined), 'Nothing to update'),
  },
};

const distinct = (list) => new Set(list).size === list.length;
const uniqueIds = (list) => distinct(list.filter((x) => x._id).map((x) => x._id.toLowerCase()));
const quizQuestion = z.object({
  _id: c.id.optional(), text: c.text(500, 'Question'), options: z.array(c.text(300, 'Option')).min(2, 'Add at least 2 options').max(6, 'Use at most 6 options'), correctIndex: z.number().int().min(0),
}).refine((q) => q.correctIndex < q.options.length, { message: 'Choose the correct option', path: ['correctIndex'] })
  .refine((q) => distinct(q.options), { message: 'Every option must be different', path: ['options'] });
const lessonFields = { _id: c.id.optional(), title: c.text(200, 'Title'), quiz: z.array(quizQuestion).max(5, 'Use at most 5 questions').refine(uniqueIds, 'Two questions have the same identifier').optional() };
const material = z.discriminatedUnion('type', [
  z.object({ ...lessonFields, type: z.literal('link'), url: c.httpUrl }),
  z.object({ ...lessonFields, type: z.literal('video'), url: c.httpUrl, durationSeconds: z.number().min(5).max(LONGEST_VIDEO).transform(Math.floor).nullish().transform((v) => v ?? undefined) }),
  z.object({ ...lessonFields, type: z.literal('text'), body: c.text(20000, 'Text') }),
]);
const courseBody = z.object({
  title: c.text(200, 'Title'), code: c.text(30, 'Code').regex(/^[\w-]+$/, 'Use letters, numbers and dashes only'),
  summary: c.optText(300), description: c.optText(10000), level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  durationHours: z.coerce.number().min(0).max(10000).optional(), materials: z.array(material).max(300).refine(uniqueIds, 'Two lessons have the same identifier').optional(),
  learning: z.object({ trackVideos: z.boolean(), inOrder: z.boolean(), readingTime: z.boolean() }).optional(), certificateTypes: z.array(type).max(3),
  eligibility: z.object({
    attendance: z.object({ totalSessions: z.coerce.number().int().min(0).max(1000), thresholdPercent: percent }),
    completion: z.object({ requiredProgressPercent: percent, minAttendancePercent: percent }),
    expert: z.object({ exam: c.nullableId }),
  }),
  partnerAccess: z.enum(['all', 'assigned']).optional(), assignedPartners: z.array(c.id).max(1000).optional(), isPublished: z.boolean().optional(),
});
export const course = {
  create: { body: courseBody }, update: { ...c.idParam, body: courseBody.partial() },
  list: { query: c.listQuery({ status: z.enum(['published', 'draft', 'archived']).optional() }) },
};

const examBody = z.object({
  course: c.id, title: c.text(200, 'Title'), instructions: c.optText(5000), passingPercent: z.coerce.number().min(1).max(100),
  questionCount: z.coerce.number().int().min(1).max(500), durationMinutes: z.coerce.number().int().min(1).max(600), maxAttempts: z.coerce.number().int().min(1).max(100),
  requiresCompletion: z.boolean().optional(), availableFrom: c.nullableDate, availableTo: c.nullableDate, isPublished: z.boolean().optional(),
});
const question = z.object({
  text: c.text(2000, 'Question'), options: z.array(c.text(500, 'Option')).min(2, 'Add at least 2 options').max(6),
  correctIndex: z.coerce.number().int().min(0), marks: z.coerce.number().int().min(1).max(100).default(1),
}).refine((q) => q.correctIndex < q.options.length, { message: 'Choose the correct option', path: ['correctIndex'] });
export const exam = {
  create: { body: examBody }, update: { ...c.idParam, body: examBody.omit({ course: true }).partial() }, question: { ...c.idParam, body: question },
  list: { query: c.listQuery({ course: c.id.optional() }) }, questions: { query: c.listQuery({ exam: c.id.optional() }) },
  answer: { ...c.idParam, body: z.object({ questionId: c.id, selectedIndex: z.number().int().min(0).max(5).nullable() }) },
  results: { query: c.listQuery({ exam: c.id.optional(), student: c.id.optional(), passed: z.enum(['true', 'false']).optional() }) },
};

const certificateFilters = { type: type.optional(), course: c.id.optional(), partner: c.id.optional(), student: c.id.optional(), status: z.enum(['valid', 'revoked']).optional() };
const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'Choose a colour');
// A point is 0.35 mm. Only changes to the standard place are sent.
const element = z.strictObject({
  x: z.number().min(0).max(PAGE.W), y: z.number().min(0).max(PAGE.H - 5), w: z.number().min(20).max(PAGE.W), size: z.number().min(0.5).max(80),
  color, align: z.enum(['left', 'center', 'right']), font: z.enum(['serif', 'sans']), bold: z.boolean(), italic: z.boolean(), hidden: z.boolean(),
}).partial();
const elements = z.strictObject(Object.fromEntries(KEYS.map((k) => [k, element.optional()]))).superRefine((all, ctx) => {
  const say = (key, message) => ctx.addIssue({ code: 'custom', path: [key], message });
  const base = standard({});
  for (const [key, change] of Object.entries(all)) {
    const e = { ...base[key], ...change };
    if (e.hidden && REQUIRED.includes(key)) say(key, 'The name, the course text, the QR code and the certificate ID must stay on the certificate');
    if (e.x + e.w > PAGE.W + 0.5) say(key, 'Part of the certificate lies outside the page. Move it to the left or make it narrower.');
    if (base[key].kind === 'text' && e.size < 5) say(key, 'Text must have a size of 5 or more');
  }
  const qr = { ...base.qr, ...all.qr };
  if (qr.w < QR_MIN) say('qr', `The QR code must be at least ${QR_MIN} wide, or phones cannot read it from paper`);
  if (qr.y + qr.w > PAGE.H) say('qr', 'The QR code must lie completely on the page');
});
export const certificate = {
  list: { query: c.listQuery(certificateFilters) }, export: { query: c.listQuery({ ...certificateFilters, format: c.format }) },
  generate: { body: z.object({ enrollmentId: c.id, type }) }, reason: { ...c.idParam, body: reason },
  verify: { params: z.object({ certificateId: z.string().trim().min(1).max(40) }), query: z.object({ via: z.enum(['manual', 'link']).default('link') }) },
  template: {
    params: z.object({ type }),
    body: z.object({
      layout: z.enum(Object.keys(layouts), 'Choose a design'), title: c.text(80, 'Title'), preamble: c.text(160, 'Opening line'), body: c.text(400, 'Body'),
      primaryColor: color, accentColor: color, paperColor: color.optional(), extra: c.optText(300), signatoryName: c.optText(120), signatoryTitle: c.optText(120), elements: elements.optional(),
    }),
  },
  templateType: { params: z.object({ type }) },
  logs: { query: c.listQuery({ certificate: c.id.optional(), result: z.enum(['valid', 'revoked', 'invalid']).optional() }) },
};

const pricingBody = z.object({
  name: c.text(120, 'Name'), kind: z.enum(PRICING_KINDS), valueType: z.enum(['flat', 'percent']),
  value: z.coerce.number().min(0).max(10_000_000).refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Use at most 2 decimal places'),
  course: c.nullableId, certificateType: z.union([type, z.literal('').transform(() => null), z.null()]).optional(), partner: c.nullableId,
  minQuantity: z.coerce.number().int().min(1).optional(), effectiveFrom: z.coerce.date().optional(), effectiveTo: c.nullableDate, isActive: z.boolean().optional(),
});
export const pricing = {
  history: { query: c.listQuery({ price: c.id.optional() }) },
  create: { body: pricingBody }, update: { ...c.idParam, body: pricingBody.partial() },
  list: { query: c.listQuery({ kind: z.enum(PRICING_KINDS).optional(), partner: c.id.optional() }) },
};
export const upload = {
  list: { query: c.listQuery({ partner: c.id.optional(), status: z.enum(['preview', 'processing', 'confirmed', 'cancelled']).optional() }) },
  // Rows carry no date, so there is no from or to.
  rows: { query: c.listQuery({ upload: c.id.optional(), valid: z.enum(['true', 'false']).optional() }).omit({ from: true, to: true }) },
};
export const payment = {
  list: { query: c.listQuery({ status: z.enum(PAYMENT_STATUSES).optional(), partner: c.id.optional(), student: c.id.optional() }) },
  refunds: { query: c.listQuery({ payment: c.id.optional() }) },
  verify: { ...c.idParam, body: z.object({ razorpay_order_id: z.string().max(100), razorpay_payment_id: z.string().max(100), razorpay_signature: z.string().max(200) }) },
  offline: { ...c.idParam, body: z.object({ reference: c.text(200, 'Payment reference') }) },
  refund: { ...c.idParam, body: z.object({ amount: z.number().int('Amount must be in paise').positive('Enter an amount'), reason: c.text(300, 'Reason') }) },
};
const leadFilters = { status: z.enum(LEAD_STATUSES).optional(), source: z.string().max(60).optional(), assignedTo: c.id.optional() };
export const lead = {
  create: {
    body: z.object({
      name: c.text(120, 'Name'), email: c.email, phone: c.optPhone, organization: c.optText(160), source: c.text(60, 'Source'),
      enquiryType: z.enum(ENQUIRY_TYPES), course: c.id.optional(), message: c.optText(3000), website: z.string().max(200).optional(),
    }),
  },
  update: {
    ...c.idParam,
    body: z.object({ status: z.enum(LEAD_STATUSES), priority: z.enum(LEAD_PRIORITIES), assignedTo: c.nullableId, followUpAt: c.nullableDate, note: c.text(2000, 'Note') }).partial(),
  },
  list: { query: c.listQuery(leadFilters) }, export: { query: c.listQuery({ ...leadFilters, format: c.format }) },
};
const permissions = z.array(z.enum(PERMISSIONS));
export const admin = {
  settings: {
    body: z.object({
      organizationName: c.text(160, 'Organization name'), supportEmail: z.union([z.literal(''), c.email]), supportPhone: c.optPhone,
      leadNotificationEmail: z.union([z.literal(''), c.email]), allowStudentRegistration: z.boolean(), autoIssueCertificates: z.boolean(),
      logoScale: z.number().int().min(50).max(150), certificateLogoScale: z.number().int().min(50).max(140),
    }).partial(),
  },
  legal: { params: z.object({ key: z.enum(['privacy', 'terms', 'refunds']) }), body: z.object({ text: c.text(40_000, 'The text'), published: z.boolean() }) },
  staffCreate: { body: z.object({ name: c.text(120, 'Name'), email: c.email, permissions }) },
  staffUpdate: { ...c.idParam, body: z.object({ name: c.text(120, 'Name'), permissions, isActive: z.boolean() }).partial() },
  report: { query: z.object({ ...c.range, format: z.enum(['json', 'xlsx', 'csv']).default('json') }) },
  audit: { query: c.listQuery({ entityType: z.string().max(40).optional(), entityId: z.string().max(40).optional(), actor: c.id.optional(), partner: c.id.optional() }) },
  list: { query: c.listQuery() },
  wholeList: { query: c.listQuery({ limit: z.coerce.number().int().min(1).max(100).optional() }) },
};
