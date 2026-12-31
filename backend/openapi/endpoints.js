// The words of the API documentation: one entry for each route, grouped by area. Everything else is read from the routers.
//
// A new route needs one line in its area, or tests/openapi.test.js fails:
//   'GET /admin/things/:id': 'Read one thing',
// The key is the method and the address as the router writes it, without /api. When a summary is not enough, use an object:
//   summary      one short line
//   description  more, when it helps the caller
//   returns      what `data` holds. Without it the answer is documented as null, or as one page for a list
//   ok           the status of success, when it is not 200
//   file         content types, when the answer is a file; orFile when it can be a file or JSON
//   example      a complete body, when the one made from the fields would not be accepted
//   answers      other statuses: { 409: '`CODE`: when it happens' }. false removes a usual one that cannot happen here
//   params       a description for one parameter, or the list of possible values for a part of the address
//   access, security, body    only for what the routers cannot tell, such as the webhook
import env from '../config/env.js';
import { FORMATS } from '../services/export/formats.js';
import { LEGAL_KEYS } from '../services/legalService.js';
import { REPORT_KEYS } from '../services/reportService.js';

const PDF = 'application/pdf';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const CSV = 'text/csv';
const ZIP = 'application/zip';
const PICTURES = ['image/png', 'image/jpeg', 'image/x-icon'];

export const info = {
  title: 'Certification Platform API', version: '1.0.0',
  description: `Courses, exams, certificates, partners, payments and enquiries.

**Try it:** open an endpoint and press **Try it out**. This page is already signed in as you, for ${env.ACCESS_TOKEN_MINUTES} minutes; after that, reload it. To try calls as someone else, run \`POST /auth/login\` and paste its \`accessToken\` under **Authorize**. Calls work on the real data of this website.

**Answers:** success is \`{ success: true, message?, data }\`, and lists add \`meta\` with \`total, page, limit, pages\`. An error is \`{ success: false, message, code, details? }\`.

**Lists:** \`page\`, \`limit\` (at most 100), \`search\`, \`searchField\`, \`sort\`, \`filter\`, \`from\` and \`to\`, plus the filters shown. \`GET /exports/sources/{key}\` lists the columns of a table. An unknown column answers 422, a column you may not see 403.

**Operators of \`filter\`:**
- text: contains, not_contains, equals, not_equals, starts_with, ends_with, empty, not_empty
- number, money, percent: eq, ne, gt, gte, lt, lte, between, empty, not_empty
- date: on, before, after, between, last_days, empty, not_empty
- fixed values: in, not_in
- yes or no: is

**Dates** without a time are whole days in India time. **Amounts** of payments are whole numbers in paise. Values of pricing rules, and money in \`filter\`, are in rupees.

**Limits:** 1,500 requests in 15 minutes from one address, and lower ones where an endpoint says so.

**Permissions:** reading needs \`<module>.view\`, changing needs \`<module>.manage\`, which includes the first. Super admins have every permission.`,
};

/** Descriptions of parameters by name, wherever they appear. */
export const fields = {
  id: 'The ID of the record, 24 characters', page: 'Starts at 1', limit: 'Rows on one page', search: 'Text to look for', from: 'First day', to: 'Last day, included',
  searchField: 'Column to search in. Without it every searchable column is used', sort: '`key:asc,key2:desc`, at most 5 columns',
  filter: 'JSON: `{ "match": "all", "conditions": [{ "field": "status", "op": "in", "value": ["active"] }] }`. `match` is `all` or `any`, and a condition can be a group. At most 3 levels and 30 conditions. The operators are at the top of this page',
  course: 'ID of a course', student: 'ID of a student', partner: 'ID of a partner', exam: 'ID of an exam', format: 'Type of file', enrollmentId: 'ID of the enrollment', materialId: 'ID of the lesson',
  token: 'The private part of the link',
};
/** Example values by field name, used wherever the real check accepts them. Invented people only. */
export const examples = {
  name: 'Example name', email: 'asha@example.test', phone: '+91 00000 00000', address: '1 Example Street, Pune', password: 'example-password-1', currentPassword: 'old-example-password-1',
  organizationName: 'Example College', contactPerson: 'Asha Rao', organizationType: 'College', country: 'IN', gstNumber: '', supportEmail: 'help@example.test', supportPhone: '', leadNotificationEmail: '',
  url: 'https://example.test/lesson', token: 'the-token-from-the-email-link', recipients: ['asha@example.test'], timezone: 'Asia/Kolkata', time: '09:00', source: 'Contact form',
  course: '64b000000000000000000001', courseId: '64b000000000000000000001', enrollmentId: '64b000000000000000000002', questionId: '64b000000000000000000003', assignedTo: '64b000000000000000000004',
  code: 'SAFE-101', title: 'Workplace safety', reason: 'The name was misspelled', reference: 'BANK-TRANSFER-1', amount: 50000,
  primaryColor: '#1f3a5f', accentColor: '#c08a2e', paperColor: '#ffffff', razorpay_order_id: 'order_example', razorpay_payment_id: 'pay_example', razorpay_signature: 'made-by-razorpay',
};

const LESSON = '`{ state, progressPercent, status, nextUnlocked }`, where `state` tells what is done, what is locked and what is still missing (`open`)';
const LOCKED = '`LESSON_LOCKED`: an earlier lesson is unfinished. `BUSY`: many requests at once for one lesson, send it again.';
const RAZORPAY = { 502: '`GATEWAY_UNREACHABLE` or `GATEWAY_ERROR`: Razorpay did not answer or refused.', 503: '`GATEWAY_OFF`: online payment is not set up.' };
const NO_STORAGE = { 503: '`STORAGE_OFF`: file storage is not set up.' };
const LINK_GONE = '`LINK_CLOSED`, `LINK_STOPPED`, `LINK_REMOVED` or `LINK_EXPIRED`, with the same word in `details.state`.';
const UNKNOWN_LINK = '`LINK_UNKNOWN`: the link does not work.';
const OWN_OR_STAFF = 'Staff with `certificates.view`, or the student or partner it belongs to';
const WHOLE = 'Returns everything, unless `limit` asks for a page.';
const REPORT_VIEW = 'The report with its settings, `nextRuns`, `lastSend`, `waiting` (addresses that have not confirmed yet), `stopped` (those that opted out) and `readOnly`';
const NOT_CHANGEABLE = '`READ_ONLY`: you can see this report but not change it.';
const EXPORT = {
  403: '`LOCKED_COLUMN`: your role cannot export a column.', 404: '`NOT_FOUND`: there is no such table.',
  422: '`UNKNOWN_COLUMN`: a column does not exist. `NO_ROWS`: nothing is selected. `SCOPE`: this table has no rows to select. `ROW_LIMIT`: more rows than your role may export.',
};
const FORMAT_422 = `${EXPORT[422]} \`ENCODING\`, \`CODEC\` or \`CELL_TOO_LONG\`: the data does not fit this format or option.`;
const FILE_TYPES = Object.values(FORMATS).map((f) => f.type.split(';')[0]);

const LEARNING_REPORT = {
  name: 'Weekly learning report', about: { mode: 'all' }, sections: ['students', 'enrollments'], recipients: ['asha@example.test'],
  schedule: { every: 'weekly', days: [1], time: '09:00', timezone: 'Asia/Kolkata' }, formats: { pdf: true, xlsx: true },
};
const EXPORT_BODY = { source: 'admin-students', scope: 'all', format: 'xlsx', columns: ['name', 'email'] };
const COURSE = {
  title: 'Workplace safety', code: 'SAFE-101', summary: 'The basics in one day', level: 'beginner', certificateTypes: ['completion'],
  materials: [{ title: 'Welcome', type: 'text', body: 'Read this first.' }, { title: 'Fire drill', type: 'video', url: 'https://example.test/video', durationSeconds: 300 }],
  eligibility: { attendance: { totalSessions: 0, thresholdPercent: 0 }, completion: { requiredProgressPercent: 100, minAttendancePercent: 0 }, expert: { exam: null } },
};
const DESIGN = { layout: 'classic', title: 'Certificate of Completion', preamble: 'This certifies that', body: 'has successfully completed the course {{courseName}}.', primaryColor: '#1f3a5f', accentColor: '#c08a2e' };

export const areas = [
  { name: 'Authentication', description: 'Signing in, passwords and devices', endpoints: {
    'POST /auth/login': { summary: 'Sign in', description: 'The refresh token is set as an HttpOnly cookie.', returns: '`{ user, accessToken }`. `user.preferences` holds the person\'s own menu order and width', answers: { 401: '`BAD_CREDENTIALS`: the email or password is wrong.', 403: '`INACTIVE`: the account is deactivated. `PARTNER_NOT_ACTIVE`: the application is not approved yet, was refused, or the account is closed.', 429: '`TOO_MANY_ATTEMPTS`: too many wrong passwords for this email.' } },
    'POST /auth/refresh': { summary: 'Get a new access token', description: 'Exchanges the refresh cookie for a new one.', security: 'refreshCookie', access: 'Anyone with the refresh cookie', returns: '`{ user, accessToken }`, as at sign-in', answers: { 401: '`SESSION_ENDED`: sign in again.' } },
    'POST /auth/logout': { summary: 'Sign out of this device', description: 'Ends the session of the refresh cookie. Also answers 200 without one.', security: 'refreshCookie', access: 'Anyone' },
    'POST /auth/register': { summary: 'Register as a student', description: 'Emails a link to set a password. The answer is the same when the email already has an account.', ok: 202, answers: { 403: '`REGISTRATION_CLOSED`: registration is switched off in the settings.' } },
    'POST /auth/forgot-password': { summary: 'Ask for a password link', description: 'The answer is the same when the email has no account.' },
    'POST /auth/reset-password': { summary: 'Set a password with the emailed link', answers: { 400: '`BAD_TOKEN`: the link is wrong or has expired.' } },
    'POST /auth/change-password': { summary: 'Change your password', description: 'Signs out your other devices.', answers: { 400: '`BAD_CREDENTIALS`: the current password is wrong.' } },
    'GET /auth/security': { summary: 'Your devices and recent sign-ins', returns: '`{ sessions, history }`' },
    'GET /auth/sessions': { summary: 'List your devices', returns: 'One page of your open sessions' },
    'GET /auth/logins': { summary: 'List your sign-ins', returns: 'One page of your sign-ins, failed ones included' },
    'DELETE /auth/sessions/:id': 'Sign out one device',
  } },
  { name: 'Website', description: 'What the public website shows and sends', endpoints: {
    'GET /settings': { summary: 'Organization details', returns: 'Name, support contacts, upload limits, `legal` (addresses of the legal pages that are on) and the versions of the logo and the browser icon' },
    'GET /legal/:key': { summary: 'Text of a legal page', params: { key: LEGAL_KEYS }, returns: '`{ text, updatedAt }`', answers: { 404: 'Also while the page is switched off.' } },
    'GET /logo': { summary: 'The logo', description: 'Add `?v=` with `logoVersion` from `GET /settings` so browsers can keep the picture for a day.', file: PICTURES, answers: { 404: '`NOT_FOUND`: no logo is set.' } },
    'GET /favicon': { summary: 'The browser icon', description: 'Add `?v=` with `faviconVersion` from `GET /settings` so browsers can keep the picture for a day.', file: PICTURES, answers: { 404: '`NOT_FOUND`: no icon is set.' } },
    'GET /courses': { summary: 'Published courses', returns: 'A list of courses, without their lessons' },
    'GET /courses/:slug': { summary: 'One published course', params: { slug: 'The last part of the address of its page' }, returns: 'The course with the titles of its lessons and what its certificates need' },
    'GET /pricing': { summary: 'Current prices', description: 'A signed-in partner also sees their own special prices.', returns: 'A list of pricing rules. Values are in rupees or percent' },
    'POST /leads': { summary: 'Send a website form', description: 'Every form of the website uses this address. `website` is a hidden trap for bots: leave it out.', ok: 201 },
    'GET /partners/document-rules': { summary: 'Papers a new partner needs, by country', returns: '`{ countries, general, byCountry, maxMb }`' },
    'POST /partners/register': { summary: 'Apply as a partner', description: 'Which papers are needed depends on `country`, a code of two letters. See `GET /partners/document-rules`.', ok: 201, answers: { 409: '`EMAIL_TAKEN`: the email already has an account.', 422: '`DOCUMENT_MISSING`: `details` names the missing papers. `LIMIT_UNEXPECTED_FILE`: a file with another name was sent.', ...NO_STORAGE } },
  } },
  { name: 'Certificates', description: 'Checking, downloading and issuing certificates', endpoints: {
    'GET /certificates/verify/:certificateId': { summary: 'Check a certificate', params: { certificateId: 'The ID printed on the certificate', via: '`manual` when a person typed the ID in' }, returns: '`status` is `valid`, `revoked` or `invalid`. A valid one adds the name, course, type, date and organization', answers: { 404: false } },
    'POST /certificates/generate': { summary: 'Issue a certificate', ok: 201, returns: 'The certificate', answers: { 404: '`NOT_FOUND`: there is no such enrollment.', 409: '`ALREADY_ISSUED`: reissue it to replace it.', 422: '`NOT_ELIGIBLE`: `details` lists what is still missing.' } },
    'GET /certificates/:id': { summary: 'Read one certificate', access: OWN_OR_STAFF, returns: '`{ certificate }`. Staff also get `history` and `verifications`' },
    'GET /certificates/:id/download': { summary: 'Download the PDF', access: OWN_OR_STAFF, file: PDF, answers: { 410: 'It was revoked. Staff can still download it.' } },
    'POST /certificates/:id/revoke': { summary: 'Revoke a certificate', returns: 'The certificate', answers: { 409: 'It is already revoked.' } },
    'POST /certificates/:id/reissue': { summary: 'Replace a certificate', description: 'Makes a new one with a new ID from the current details. The old one becomes invalid.', ok: 201, returns: 'The new certificate', answers: { 409: 'It was already replaced.', 422: '`NOT_ELIGIBLE`: `details` lists what is missing.' } },
  } },
  { name: 'Student portal', description: 'The signed-in student\'s own courses, exams and certificates', endpoints: {
    'GET /students/dashboard': { summary: 'Overview', returns: '`{ profile, courses, certificates, pendingExams, results, activity }`' },
    'GET /students/profile': { summary: 'Your profile', returns: 'The student' },
    'PUT /students/profile': { summary: 'Change your profile', returns: 'The student' },
    'GET /students/courses': { summary: 'Your courses', returns: 'A list of enrollments with their course' },
    'GET /students/courses/:id': { summary: 'One course with its lessons', params: { id: 'ID of the enrollment' }, returns: '`{ enrollment, goals }`. Lessons are in `enrollment.course.materials`, each with its `state`. A locked lesson has no content, and right quiz answers are never included' },
    'PUT /students/courses/:enrollmentId/materials/:materialId': { summary: 'Mark a lesson as done or not done', returns: `${LESSON}. The fields of the enrollment stand next to them`, answers: { 409: `${LOCKED} \`LESSON_NOT_READY\`: \`details\` lists what is missing. \`LESSON_FINAL\`: it cannot be undone.` } },
    'POST /students/courses/:enrollmentId/materials/:materialId/open': { summary: 'Open a lesson', description: 'Starts the reading and watching clock, once.', returns: LESSON, answers: { 409: LOCKED } },
    'POST /students/courses/:enrollmentId/materials/:materialId/watch': { example: { ranges: [[0, 30]], durationSeconds: 300 }, summary: 'Report watched parts of a video', description: '`ranges` is a list of `[from, to]` in seconds. At most twice the time since the last report is credited, so send again what is missing from `state.video.ranges`.', returns: LESSON, answers: { 409: LOCKED } },
    'POST /students/courses/:enrollmentId/materials/:materialId/quiz': { summary: 'Answer the quiz of a lesson', description: 'One answer for each question. `option` counts from 0. All must be right.', returns: `${LESSON}, with \`passed, correct, total, retryInSeconds\``, answers: { 409: `${LOCKED} \`QUIZ_WAIT\`: wait \`details.retryInSeconds\` after a miss.` } },
    'GET /students/exams': { summary: 'Exams of your courses', returns: 'A list of exams with your attempts. `blocked` is the reason when one cannot be started' },
    'POST /students/exams/:id/start': { summary: 'Start an exam, or go on with it', returns: 'The attempt with its questions, without the right answers', answers: { 409: '`NOT_OPEN_YET`, `CLOSED`, `COURSE_INCOMPLETE` or `NO_ATTEMPTS_LEFT`. Without a code: the exam has too few questions.' } },
    'GET /students/attempts/:id': { summary: 'Read an attempt', returns: 'The attempt, without the right answers' },
    'PUT /students/attempts/:id/answer': { summary: 'Save one answer', description: '`selectedIndex` counts from 0. null clears the answer.', answers: { 409: '`EXAM_ENDED`: the exam was handed in or the time is over.' } },
    'POST /students/attempts/:id/submit': { summary: 'Hand in an exam', returns: 'The attempt with its result' },
    'GET /students/results': { summary: 'Your exam results', description: WHOLE },
    'GET /students/certificates': { summary: 'Your certificates', description: WHOLE },
  } },
  { name: 'Partner portal', description: 'The signed-in partner\'s own students, uploads, orders and certificates', endpoints: {
    'GET /partners/dashboard': { summary: 'Overview', returns: '`{ totals, payments, uploads, registrationFee }`' },
    'GET /partners/profile': { summary: 'Your organization', returns: 'The partner' },
    'PUT /partners/profile': { summary: 'Change your organization\'s details', returns: 'The partner' },
    'GET /partners/courses': { summary: 'Courses you can enroll students in', description: WHOLE },
    'GET /partners/upload-template': { summary: 'Download the Excel template for students', file: XLSX },
    'POST /partners/upload-excel': { summary: 'Upload a list of students', description: 'Checks the rows and calculates the price. Nothing is saved for the students until it is confirmed.', ok: 201, returns: '`{ upload, quote }`. `pricingProblem` replaces the quote when no price is set', answers: { 409: '`DUPLICATE_UPLOAD`: this exact file was imported before.', 422: '`NO_FILE`, `UNREADABLE_FILE`, `MISSING_COLUMNS`, `EMPTY_FILE`, `TOO_MANY_ROWS` or `FILE_TOO_COMPLEX`: the file cannot be used.' } },
    'GET /partners/uploads': 'List your uploads',
    'GET /partners/uploads/:id': { summary: 'Read one upload', returns: '`{ upload, quote }` before it is confirmed, then `{ upload }`' },
    'DELETE /partners/uploads/:id': { summary: 'Discard an upload', answers: { 404: false, 409: 'Only an upload that is not confirmed can be discarded. Also when it does not exist.' } },
    'POST /partners/uploads/:id/confirm': { summary: 'Confirm an upload', description: 'Creates the enrollments and one order for all of them.', returns: 'The order', answers: { 402: '`REGISTRATION_FEE_DUE`: pay the registration fee first.', 409: '`DUPLICATE_UPLOAD` or `IMPORT_CONFLICT`. Without a code: it was already confirmed or cancelled.', 422: '`PRICE_NOT_SET`: staff must set a price first.' } },
    'GET /partners/uploads/:id/rows': { summary: 'List the rows of an upload', params: { valid: '`false` shows only the rows with a problem' } },
    'GET /partners/uploads/:id/errors': { summary: 'Download the rows with problems', file: XLSX },
    'GET /partners/students': 'List your students',
    'GET /partners/certificates': 'List your students\' certificates',
    'GET /partners/certificates/download-all': { summary: 'Download certificates as one ZIP', description: 'The valid ones that match the filters, at most 500. `page` and `limit` have no effect.', file: ZIP, returns: 'The ZIP file', answers: { 404: 'No valid certificate matches.', 422: 'Also when more than 500 match.' } },
    'GET /partners/payments': 'List your orders',
    'GET /partners/payments/:id': { summary: 'Read one order', returns: 'The order with its price breakdown. Amounts are in paise' },
    'POST /partners/payments/:id/checkout': { summary: 'Start an online payment', description: 'Creates the Razorpay order, or uses the one that exists.', returns: 'What the Razorpay window needs: `{ keyId, orderId, amount, currency, name, description, prefill }`', answers: { 409: 'The order can no longer be paid.', ...RAZORPAY } },
    'POST /partners/payments/:id/verify': { summary: 'Confirm an online payment', description: 'Send what the Razorpay window returned.', returns: '`{ _id, status, orderRef }`', answers: { 400: '`BAD_SIGNATURE`: the payment could not be verified.', 409: '`PAYMENT_MISMATCH`: the amount or order does not match.', ...RAZORPAY } },
    'POST /partners/payments/:id/cancel': { summary: 'Cancel an unpaid order', answers: { 403: 'The registration fee can only be waived by staff.', 409: 'It is paid, or a payment is being confirmed.', 502: RAZORPAY[502] } },
  } },
  { name: 'Account and header', description: 'Profile, menu, search and notifications of whoever is signed in', endpoints: {
    'GET /me': { summary: 'Who is signed in', returns: '`{ id, name, email, role, avatarUrl, company, searchEnabled }`' },
    'PUT /me/preferences/sidebar-order': { example: { value: { v: 2, groups: [{ g: 'people', items: ['students', 'partners'] }] } }, summary: 'Save your menu order', description: 'Always the whole order. `g` is a group, `items` are its entries.', returns: '`{ value }`' },
    'PUT /me/preferences/sidebar-width': { summary: 'Save your menu width', description: 'Kept between 232 and 360.', returns: '`{ value }`, as it was saved' },
    'GET /search/palette': { summary: 'Best matches for a few letters', params: { q: 'Text to look for', module: 'Only one module, as named by `GET /search/modules`', perGroup: 'Matches in each group' }, returns: 'Matches, grouped by module', answers: { 404: '`SEARCH_OFF`: search is turned off.' } },
    'GET /search/modules': { summary: 'Modules you can search', returns: 'A list of `{ module, label, icon }`', answers: { 404: '`SEARCH_OFF`: search is turned off.' } },
    'GET /search': { summary: 'Search', description: '8 results on a page.', params: { q: 'Text to look for', module: 'One or more modules', type: 'One or more types', status: 'One or more statuses', date: '`7`, `30` or `90` days, or `custom` with `from` and `to`. Anything else is ignored', from: 'First day, YYYY-MM-DD. Only with `date=custom`', to: 'Last day, YYYY-MM-DD. Only with `date=custom`', sort: 'Order of the results' }, returns: 'Results with the number for each filter. `limited` is true when your role leaves out some modules', answers: { 404: '`SEARCH_OFF`: search is turned off.' } },
    'GET /notifications': { summary: 'Your notifications', description: 'Newest first.', params: { cursor: '`nextCursor` of the page before' }, returns: '`{ items, nextCursor, unread }`' },
    'GET /notifications/unread-count': { summary: 'Number of unread notifications', returns: '`{ count }`' },
    'POST /notifications/read-all': { summary: 'Mark all notifications as read', returns: '`{ updated }`' },
    'POST /notifications/:id/read': { summary: 'Mark one notification as read', ok: 204 },
  } },
  { name: 'Exports', description: 'Any table as a file. Everyone exports only what they may see', endpoints: {
    'GET /exports/sources/:key': { summary: 'Columns of a table', params: { key: 'Name of the table, such as `admin-students`' }, returns: 'The columns with their types and options, and the most rows you may export' },
    'POST /exports/count': { example: EXPORT_BODY, summary: 'Count the rows of an export', returns: '`{ rows }`', answers: EXPORT },
    'POST /exports/preview': { example: EXPORT_BODY, summary: 'Preview an export', description: 'Builds the real file from the first 200 rows and tells what is in it.', returns: '`{ filename, size, totalRows, shownRows, truncated, facts, view, token }`', answers: { ...EXPORT, 422: FORMAT_422 } },
    'GET /exports/preview/:token/download': { summary: 'Download the previewed file', params: { token: '`token` of the preview' }, file: FILE_TYPES, returns: 'The file', answers: { 404: false, 410: '`PREVIEW_GONE`: it is no longer kept, or it did not hold every row.' } },
    'POST /exports': { example: EXPORT_BODY, summary: 'Export a table', file: FILE_TYPES, returns: 'The file, when it is ready within 10 seconds', answers: { 202: '`{ jobId, filename }`: it takes longer. A link is emailed when it is ready', ...EXPORT, 422: FORMAT_422, 429: '`TOO_MANY_EXPORTS`: wait for a running one to finish.' } },
    'GET /exports/jobs/:id': { summary: 'State of a long export', returns: '`{ _id, status, name, filename, createdAt }`, with `size, rows, expiresAt` when it is done and `error` when it failed' },
    'GET /exports/jobs/:id/download': { summary: 'Download a long export', description: 'Kept for 24 hours, for the same person only.', file: FILE_TYPES, returns: 'The file', answers: { 409: '`NOT_READY`: still being made. `EXPORT_FAILED`: it could not be made.', 410: '`EXPIRED`: export it again.' } },
  } },
  { name: 'Scheduled reports', description: 'Reports sent by email at fixed times. Partners get only their own data', endpoints: {
    'GET /scheduled-reports/options': { summary: 'Choices for building a report', returns: 'Parts, starting points, login history choices, limits and whether email is set up' },
    'GET /scheduled-reports/people': { summary: 'People a report can be about', params: { left: '`true` includes those who left' }, returns: 'A list of people with their partner', answers: { 403: 'Choosing people needs access to partners and students.' } },
    'GET /scheduled-reports/partners': { summary: 'Partners a report can be about', returns: 'A list of `{ _id, name, status, people }`', answers: { 403: 'Choosing partners needs access to partners, and partners cannot do it.' } },
    'POST /scheduled-reports/preview': { example: { report: LEARNING_REPORT, kind: 'email' }, summary: 'Preview a report', description: 'Send `report`, or `id` for a saved one. A saved one needs only `reports.view`, a new one `reports.manage`.', returns: 'For `email` the subject, HTML and text. For `pdf` and `xlsx` the file in `base64`', answers: { 403: '`READ_ONLY`: it holds data you may not see.', 404: '`NOT_FOUND`: there is no such report.' } },
    'POST /scheduled-reports/schedule': { example: { schedule: LEARNING_REPORT.schedule, name: LEARNING_REPORT.name }, summary: 'Next send times and final subject', returns: '`nextRuns`, the subject and the schedule as a sentence' },
    'POST /scheduled-reports/login-size': { example: { report: { ...LEARNING_REPORT, about: { mode: 'chosen', partners: [examples.course] }, loginHistory: { dates: 'last30' } } }, summary: 'Rows a login history would hold', returns: '`{ logins, people, capped, limit, sentence, periodLabel }`' },
    'POST /scheduled-reports/test': { example: { report: LEARNING_REPORT }, summary: 'Send a test to yourself', returns: 'Whether it was sent', answers: { 429: '`DAILY_LIMIT`: today\'s emails are used up.' } },
    'GET /scheduled-reports/sends': { summary: 'List sent reports', params: { report: 'ID of a report' } },
    'GET /scheduled-reports/sends/:id': { summary: 'Read one sent report', returns: 'The result for each recipient and a summary of the content' },
    'GET /scheduled-reports/sends/:id/:kind': { summary: 'Download the file of a sent report', file: [PDF, XLSX], returns: 'The file', answers: { 403: '`READ_ONLY`: it holds data you may not see.', 410: '`FILE_REMOVED`: files are deleted after 30 days.' } },
    'GET /scheduled-reports': { summary: 'List reports', returns: 'One page of reports. `meta.on` counts those that are switched on' },
    'POST /scheduled-reports': { example: LEARNING_REPORT, summary: 'Create a report', ok: 201, returns: REPORT_VIEW, answers: { 409: '`REPORT_LIMIT`: a partner can have at most 20 reports.' } },
    'GET /scheduled-reports/:id': { summary: 'Read one report', returns: REPORT_VIEW },
    'PUT /scheduled-reports/:id': { example: LEARNING_REPORT, summary: 'Change a report', description: 'Send the whole report.', returns: REPORT_VIEW, answers: { 403: NOT_CHANGEABLE } },
    'DELETE /scheduled-reports/:id': { summary: 'Delete a report', description: 'Keeps the list of sent reports and closes the links in their emails.', returns: '`{ _id }`', answers: { 403: NOT_CHANGEABLE } },
    'POST /scheduled-reports/:id/state': { summary: 'Switch a report on or off', returns: REPORT_VIEW, answers: { 403: NOT_CHANGEABLE, 409: '`OWNER_MISSING`: nobody with access owns the report any more.' } },
    'POST /scheduled-reports/:id/send-now': { summary: 'Send a report now', returns: 'The result for each recipient', answers: { 403: NOT_CHANGEABLE, 409: '`BUSY`: it is being sent right now. `OWNER_MISSING`: nobody with access owns it any more.', 429: '`DAILY_LIMIT`: today\'s emails are used up.' } },
  } },
  { name: 'Report links', description: 'For people who got a report by email. The token in the address is the key, so there is no sign-in', endpoints: {
    'GET /report-links/confirm/:token': { summary: 'Read the question whether reports may be sent', description: 'Changes nothing.', returns: '`{ product, organization, email, state, expiresAt }`', answers: { 404: UNKNOWN_LINK, 410: LINK_GONE } },
    'POST /report-links/confirm/:token': { summary: 'Say yes to reports', returns: 'As when reading the question', answers: { 404: UNKNOWN_LINK, 410: LINK_GONE } },
    'POST /report-links/confirm/:token/stop': { summary: 'Say no to reports for good', returns: '`{ email, state }`', answers: { 404: UNKNOWN_LINK, 410: LINK_GONE } },
    'GET /report-links/:token': { summary: 'Open a report', description: 'Works for 30 days.', returns: 'The report, its tables and the links to its files', answers: { 404: UNKNOWN_LINK, 410: LINK_GONE } },
    'GET /report-links/:token/:kind': { summary: 'Download a file of a report', file: [PDF, XLSX], returns: 'The file', answers: { 404: UNKNOWN_LINK, 410: LINK_GONE } },
    'POST /report-links/:token/stop': { summary: 'Stop all reports from this sender', description: 'Also works after the link has expired.', returns: '`{ title, email, sender, already, stopped }`', answers: { 404: UNKNOWN_LINK } },
    'POST /report-links/:token/resume': { summary: 'Undo the stop', returns: '`{ title, email, sender, already, stopped }`', answers: { 404: UNKNOWN_LINK } },
  } },
  { name: 'Admin: reports', description: 'Figures for staff', endpoints: {
    'GET /admin/dashboard': { summary: 'Overview', returns: '`{ totals, certificatesByType, leadsByStatus, series }`. Money is in paise' },
    'GET /admin/reports/:key': { summary: 'Run a report', params: { key: REPORT_KEYS }, returns: '`{ key, title, columns, rows }`, or the file when `format` is xlsx or csv', orFile: [XLSX, CSV] },
  } },
  { name: 'Admin: students', description: 'Students and their enrollments', endpoints: {
    'GET /admin/students': 'List students',
    'POST /admin/students': { summary: 'Add a student', description: 'Emails a link to set a password.', ok: 201, returns: 'The student', answers: { 409: '`EMAIL_TAKEN`: the email is in use.' } },
    'GET /admin/students/:id': { summary: 'Read one student', returns: '`{ student, enrollments, certificates, attempts, payments }`' },
    'PUT /admin/students/:id': { summary: 'Change a student', returns: 'The student' },
    'DELETE /admin/students/:id': 'Delete a student',
    'POST /admin/students/:id/enrollments': { summary: 'Enroll a student in a course', ok: 201, returns: 'The enrollment', answers: { 409: 'A certificate type is waiting for a partner\'s payment.', 422: 'Also when the course does not offer a certificate type.' } },
    'GET /admin/enrollments': 'List enrollments',
    'PUT /admin/enrollments/:id': { example: { sessionsAttended: 4 }, summary: 'Record attendance, complete or cancel an enrollment', returns: 'The enrollment', answers: { 409: 'It is not active, or a payment for it is pending.', 422: 'Also when there are more sessions than the course has.' } },
  } },
  { name: 'Admin: partners', description: 'Partners, their papers and uploads', endpoints: {
    'GET /admin/partners': 'List partners',
    'GET /admin/partners/:id': { summary: 'Read one partner', returns: '`{ partner, documentRules, totals, payments, uploads, registrationFee, activity, enrollments, certificates }`' },
    'PUT /admin/partners/:id': { summary: 'Change a partner', returns: 'The partner' },
    'POST /admin/partners/:id/status': { summary: 'Approve, refuse or deactivate a partner', returns: 'The partner', answers: { 409: 'The partner cannot change from its current status to this one.' } },
    'GET /admin/partners/:id/documents/:key': { summary: 'Download a paper of a partner', description: 'Every download is logged.', file: [PDF, 'image/png', 'image/jpeg'], returns: 'The file' },
    'POST /admin/partners/:id/documents/:key': { summary: 'Add or replace a paper of a partner', ok: 201, answers: NO_STORAGE },
    'GET /admin/uploads': 'List uploads of all partners',
  } },
  { name: 'Admin: courses', description: 'Courses, lessons and what certificates need', endpoints: {
    'GET /admin/courses': 'List courses',
    'POST /admin/courses': { example: COURSE, summary: 'Add a course', ok: 201, returns: 'The course', answers: { 409: '`DUPLICATE`: the code is in use.', 422: '`VIDEO_LENGTH`: video tracking is on and a video has no `durationSeconds`.' } },
    'GET /admin/courses/:id': { summary: 'Read one course', returns: '`{ course, exams }`' },
    'PUT /admin/courses/:id': { example: { title: COURSE.title, isPublished: true }, summary: 'Change a course', description: '`materials` replaces the whole list. Send each `_id` back, or students lose what they finished.', returns: 'The course', answers: { 409: '`DUPLICATE`: the code is in use.', 422: '`VIDEO_LENGTH`: video tracking is on and a video has no `durationSeconds`.' } },
    'DELETE /admin/courses/:id': { summary: 'Archive a course', returns: 'The course' },
    'POST /admin/courses/:id/restore': { summary: 'Restore an archived course', returns: 'The course' },
  } },
  { name: 'Admin: exams', description: 'Exams, questions and results', endpoints: {
    'GET /admin/exams': 'List exams',
    'GET /admin/exams/results': 'List exam results',
    'POST /admin/exams': { summary: 'Add an exam', description: 'It starts unpublished. Add questions, then publish it.', ok: 201, returns: 'The exam', answers: { 404: '`NOT_FOUND`: there is no such course.' } },
    'GET /admin/exams/:id': { summary: 'Read one exam', returns: '`{ exam, questions }`' },
    'PUT /admin/exams/:id': { summary: 'Change an exam', returns: 'The exam', answers: { 422: 'Also when it is published with too few questions.' } },
    'DELETE /admin/exams/:id': { summary: 'Delete an exam', answers: { 409: 'It decides the expert certificate of a course.' } },
    'GET /admin/exams/:id/questions': 'List the questions of an exam',
    'POST /admin/exams/:id/questions': { example: { text: 'What do you do first when there is a fire?', options: ['Warn others', 'Finish your work'], correctIndex: 0, marks: 1 }, summary: 'Add a question', description: '`correctIndex` counts from 0.', ok: 201, returns: 'The question' },
    'PUT /admin/questions/:id': { example: { text: 'What do you do first when there is a fire?', options: ['Warn others', 'Finish your work'], correctIndex: 0, marks: 1 }, summary: 'Change a question', returns: 'The question' },
    'DELETE /admin/questions/:id': { summary: 'Delete a question', answers: { 409: 'The published exam would have too few questions.' } },
  } },
  { name: 'Admin: certificates', description: 'Records, checks and the design of certificates', endpoints: {
    'GET /admin/certificates': 'List certificates',
    'GET /admin/certificates/export': { summary: 'Download the list of certificates', description: 'At most 50,000 rows. `page` and `limit` have no effect.', file: [XLSX, CSV], returns: 'The file' },
    'GET /admin/certificates/verifications': 'List checks of certificates',
    'GET /admin/certificate-templates': { summary: 'Designs of the three certificate types', returns: 'A list of templates' },
    'PUT /admin/certificate-templates/:type': { example: DESIGN, summary: 'Change a design', description: 'Only new certificates use it.', returns: 'The template', answers: { 404: false, 422: '`NO_BACKGROUND`: the layout `own` needs an uploaded background.' } },
    'POST /admin/certificate-templates/:type/preview': { example: DESIGN, summary: 'Preview a design as PDF', description: 'Changes nothing.', file: PDF, returns: 'A sample certificate', answers: { 404: false } },
    'POST /admin/certificate-templates/:type/signature': { summary: 'Upload the signature of a design', answers: { 404: false, ...NO_STORAGE } },
    'POST /admin/certificate-templates/:type/background': { summary: 'Upload your own background for a design', description: 'Used on certificates once `layout` is saved as `own`.', answers: { 404: false, ...NO_STORAGE } },
  } },
  { name: 'Admin: pricing', description: 'Fees, discounts and taxes', endpoints: {
    'GET /admin/pricing': 'List pricing rules',
    'POST /admin/pricing': { example: { name: 'Completion certificate', kind: 'certificate_fee', valueType: 'flat', value: 250, certificateType: 'completion' }, summary: 'Add a pricing rule', description: '`value` is in rupees or percent.', ok: 201, returns: 'The rule', answers: { 422: '`INVALID_RULE`: the parts of the rule do not fit together.' } },
    'PUT /admin/pricing/:id': { summary: 'Change a pricing rule', description: 'Existing orders keep their old price.', returns: 'The rule', answers: { 422: '`INVALID_RULE`: the parts of the rule do not fit together.' } },
    'DELETE /admin/pricing/:id': 'Delete a pricing rule',
    'GET /admin/pricing/:id/history': { summary: 'Changes of a pricing rule', description: WHOLE },
  } },
  { name: 'Admin: payments', description: 'Orders, refunds and payments outside Razorpay', endpoints: {
    'GET /admin/payments': 'List orders',
    'GET /admin/payments/:id': { summary: 'Read one order', returns: 'The order with its price breakdown. Amounts are in paise' },
    'GET /admin/payments/:id/refunds': 'List the refunds of an order',
    'POST /admin/payments/:id/offline': { summary: 'Record a payment made another way', returns: 'The order', answers: { 409: 'The order is not open.' } },
    'POST /admin/payments/:id/refund': { summary: 'Refund an order', description: '`amount` is in paise.', returns: 'The order', answers: { 422: 'Also when the amount is more than what is left.', 502: 'Razorpay did not confirm the refund. Check its dashboard before you try again.' } },
    'POST /admin/payments/:id/cancel': { summary: 'Cancel an unpaid order', answers: { 409: 'It is paid, or a payment is being confirmed.', 502: RAZORPAY[502] } },
  } },
  { name: 'Admin: leads', description: 'Enquiries from the website', endpoints: {
    'GET /admin/leads': 'List enquiries',
    'GET /admin/leads/analytics': { summary: 'Enquiries in numbers', returns: '`{ byStatus, sources, dueFollowUps }`' },
    'GET /admin/leads/assignees': { summary: 'Staff who can be assigned', returns: 'A list of `{ _id, name }`' },
    'GET /admin/leads/export': { summary: 'Download the list of enquiries', description: 'At most 50,000 rows. `page` and `limit` have no effect.', file: [XLSX, CSV], returns: 'The file' },
    'GET /admin/leads/:id': { summary: 'Read one enquiry', returns: 'The enquiry' },
    'PUT /admin/leads/:id': { example: { status: 'contacted', note: 'Called, wants a demo' }, summary: 'Change an enquiry or add a note', returns: 'The enquiry', answers: { 422: 'Also when it is assigned to someone who is not active staff.' } },
    'DELETE /admin/leads/:id': 'Delete an enquiry',
  } },
  { name: 'Admin: settings', description: 'Organization, legal pages, staff and the audit log', endpoints: {
    'GET /admin/settings': { summary: 'Read all settings', returns: 'The settings, the legal texts and which services are set up' },
    'PUT /admin/settings': 'Change settings',
    'PUT /admin/settings/legal/:key': { summary: 'Save a legal page', answers: { 404: false, 422: '`OPEN_PLACES`: it cannot be shown while it has places in [square brackets].' } },
    'POST /admin/settings/logo': { summary: 'Upload the logo', answers: NO_STORAGE },
    'POST /admin/settings/favicon': { summary: 'Upload the browser icon', answers: NO_STORAGE },
    'GET /admin/audit-logs': 'List what staff and partners did',
    'GET /admin/staff': { summary: 'List staff', description: WHOLE },
    'POST /admin/staff': { summary: 'Add a staff member', description: 'Emails a link to set a password.', ok: 201, returns: 'The staff member', answers: { 409: '`EMAIL_TAKEN`: the email is in use.' } },
    'PUT /admin/staff/:id': { summary: 'Change a staff member', returns: 'The staff member', answers: { 403: 'A super admin cannot be changed here.' } },
  } },
  { name: 'System', description: 'For machines: monitoring, timers, Razorpay and this documentation', endpoints: {
    'GET /health': { summary: 'Is the database reachable?', returns: '`{ database: "connected" }`', answers: { 503: '`{ success: false, data: { database: "disconnected" } }`' } },
    'GET /cron': { summary: 'Run every background job that is due', description: 'Called by a timer, with the secret of the server and not with an access token.', security: 'cronSecret', access: 'Callers with the `CRON_SECRET`', returns: '`jobs`, each with `done`, `failed` or `already running`', answers: { 202: 'The jobs still run after 20 seconds and go on', 401: '`UNAUTHENTICATED`: the secret is missing or wrong.', 500: '`JOBS_FAILED`: a job failed. The reason is in the server log.', 503: '`CRON_OFF`: no secret is set.' } },
    'POST /payments/webhook': {
      summary: 'Receive events from Razorpay', description: 'Each event is processed once.', security: 'webhookSignature', access: 'Razorpay, with a valid signature', returns: '`{ result }`: `processed` or `duplicate`',
      body: { type: 'object', description: 'An event as Razorpay sends it', properties: { event: { type: 'string', examples: ['payment.captured'] }, payload: { type: 'object' } } },
      answers: { 400: '`BAD_SIGNATURE`: the signature is wrong.', 503: 'No webhook secret is set.' },
    },
    'GET /openapi.json': { summary: 'This document', description: 'Only for super admins, like the page `/api/docs` that shows it. Off when the server has `API_DOCS=false`.', file: 'application/json', returns: 'An OpenAPI 3.1 document' },
    'GET /docs': { summary: 'This page', file: 'text/html', returns: 'The page' },
  } },
];
