# API reference

Base path `/api`. Send `Authorization: Bearer <accessToken>` on protected routes. The refresh token is an HttpOnly cookie.

Success: `{ success: true, message?, data, meta? }`. Lists add `meta: { total, page, limit, pages }`.
Error: `{ success: false, message, code, details? }`. For validation errors `details` maps each field to its message.
Lists accept `page`, `limit` (max 100), `search`, `from` and `to` (YYYY-MM-DD) plus the filters shown. Dates mean whole days in India time. Payment amounts are integers in paise; pricing rule values are in rupees.

### Search, sort and filter on lists
| Parameter | Meaning |
|---|---|
| searchField | Column key to search in. Default: every searchable column |
| sort | `key:asc,key2:desc`, up to 5 |
| filter | JSON: `{ "match": "all" or "any", "conditions": [{ "field", "op", "value" }, or a nested group] }`. Up to 3 levels and 30 conditions |

| Column type | `op` |
|---|---|
| text | contains, not_contains, equals, not_equals, starts_with, ends_with, empty, not_empty |
| number, money, percent | eq, ne, gt, gte, lt, lte, between, empty, not_empty. Money values are in rupees |
| date, datetime | on, before, after, between, last_days, empty, not_empty |
| enum | in, not_in |
| boolean | is |

`GET /exports/sources/:key` lists a table's columns, types and options. An unknown column or `op` returns 422, a column you may not see 403.

## Public
| Method | Path | Notes |
|---|---|---|
| GET | /health | Database status |
| GET | /cron | Runs every background job that is due. Needs `Authorization: Bearer <CRON_SECRET>`: 401 when wrong, 503 when no secret is set. 200 lists each job with `done`, `failed` or `already running`; 500 when any job failed; 202 after 20 seconds, when the work continues |
| GET | /settings, /logo, /favicon | Organization details. Add `?v=` with `logoVersion` or `faviconVersion` so browsers can keep the picture |
| GET | /courses, /courses/:slug | Published courses, without the material's content |
| GET | /pricing | Live prices. A signed-in partner also sees their own |
| POST | /leads | Every website form. `name, email, phone?, organization?, source, enquiryType, course?, message?` |
| GET | /certificates/verify/:certificateId | `status`: valid, revoked or invalid. `?via=manual` when typed in |

## Authentication
| Method | Path | Body |
|---|---|---|
| POST | /auth/login | `email, password` |
| POST | /auth/refresh, /auth/logout | Uses the cookie |
| POST | /auth/register | Student: `name, email, phone?`. Emails a password link. Must be enabled in settings |
| POST | /auth/forgot-password | `email` |
| POST | /auth/reset-password | `token, password` |
| POST | /auth/change-password | `currentPassword, password` |
| GET | /auth/sessions, /auth/logins | The same two lists, paged |
| GET | /auth/security | Devices and login history |
| DELETE | /auth/sessions/:id | Sign out one device |

## Student (role: student)
| Method | Path | Notes |
|---|---|---|
| GET | /students/dashboard, /profile, /courses, /courses/:id, /exams, /results, /certificates | All under `/students` |
| PUT | /students/profile | `phone, address` |
| PUT | /students/courses/:enrollmentId/materials/:materialId | `done` |
| POST | /students/exams/:id/start | Starts or resumes an attempt |
| GET | /students/attempts/:id | Never includes correct answers |
| PUT | /students/attempts/:id/answer | `questionId, selectedIndex` |
| POST | /students/attempts/:id/submit | Returns the result |

## Partner (role: partner, approved)
| Method | Path | Notes |
|---|---|---|
| POST | /partners/register | Public. `organizationName, contactPerson, email, phone, address, organizationType, gstNumber?, password` |
| GET | /partners/dashboard, /profile, /courses, /students, /uploads, /payments, /certificates | All under `/partners` |
| PUT | /partners/profile | |
| GET | /partners/upload-template | Excel template |
| POST | /partners/upload-excel | Multipart `file`. Returns a preview and quote; writes no students |
| GET / DELETE | /partners/uploads/:id | Preview or result / discard a preview |
| POST | /partners/uploads/:id/confirm | Creates enrollments and the order |
| GET | /partners/uploads/:id/rows | Rows of one upload |
| GET | /partners/uploads/:id/errors | Excel error report |
| GET | /partners/certificates/download-all | ZIP, up to 500 |
| GET | /partners/payments/:id | Includes the price breakdown |
| POST | /partners/payments/:id/checkout | Creates or reuses the Razorpay order |
| POST | /partners/payments/:id/verify | Razorpay's `razorpay_order_id, razorpay_payment_id, razorpay_signature` |
| POST | /partners/payments/:id/cancel | Unpaid orders only |

## Certificates
| Method | Path | Access |
|---|---|---|
| GET | /certificates/:id, /certificates/:id/download | Staff, or the student or partner it belongs to |
| POST | /certificates/generate | `enrollmentId, type`. certificates.manage |
| POST | /certificates/:id/revoke, /certificates/:id/reissue | `reason`. certificates.manage |

## Payments webhook
`POST /payments/webhook`: called by Razorpay. Needs a valid `x-razorpay-signature`; each event is processed once.

## Admin (roles: admin, super_admin)
All under `/admin`. Reading needs `<module>.view`, changing needs `<module>.manage`. Super admins have every permission.

| Module | Routes |
|---|---|
| reports | GET /dashboard, GET /reports/:key (`format`: json, xlsx, csv). Keys: certificates-by-type, certificates-by-course, enrollments, partners, revenue, payments, leads, growth |
| students | GET, POST /students. GET, PUT, DELETE /students/:id. POST /students/:id/enrollments (`courseId, certificateTypes`). GET /enrollments. PUT /enrollments/:id (`sessionsAttended`, `markComplete` or `cancel`) |
| partners | GET /partners. GET, PUT /partners/:id. POST /partners/:id/status (`status, reason?`) |
| courses | GET, POST /courses. GET, PUT, DELETE (archive) /courses/:id. POST /courses/:id/restore |
| exams | GET, POST /exams. GET /exams/results. GET, PUT, DELETE /exams/:id. POST /exams/:id/questions. PUT, DELETE /questions/:id |
| certificates | GET /certificates, /certificates/export, /certificates/verifications, /certificate-templates. PUT /certificate-templates/:type. POST /certificate-templates/:type/preview, /certificate-templates/:type/signature |
| pricing | GET, POST /pricing. PUT, DELETE /pricing/:id. GET /pricing/:id/history |
| payments | GET /payments, /payments/:id. POST /payments/:id/offline (`reference`), /payments/:id/refund (`amount, reason`), /payments/:id/cancel |
| leads | GET /leads, /leads/analytics, /leads/assignees, /leads/export. GET, PUT, DELETE /leads/:id |
| settings | GET, PUT /settings. POST /settings/logo, /settings/favicon (PNG, JPEG or ICO, 1 MB). Sizes in percent: `logoScale` 50 to 150 for the website, `certificateLogoScale` 50 to 140. GET /audit-logs |
| super admin only | GET, POST /staff. PUT /staff/:id |
| detail lists | GET /uploads, /exams/:id/questions, /payments/:id/refunds |

## Header (any signed-in role)
| Method | Path | Notes |
|---|---|---|
| GET | /me | Profile for the header, and `searchEnabled` |
| GET | /search/palette?q= | Best matches grouped by module |
| GET | /search | `q, page, sort` and filters. 8 per page with filter counts. `limited` (staff only) is true when the role leaves out some modules; it never depends on the search |
| GET | /search/modules | Modules the caller can search |
| GET | /notifications, /notifications/unread-count | Newest first, by cursor |
| POST | /notifications/:id/read | 204; 404 when it is not yours |
| POST | /notifications/read-all | |

Search allows 30 requests per 10 seconds per person, then 429 with `Retry-After`. With `GLOBAL_SEARCH=false` it returns 404 `SEARCH_OFF`.

## Exports (any signed-in role, own data only)
Body: `source, scope (filtered, all, selected), format, columns[], query { search, searchField, filter, sort, params }, ids[], options`. Formats: xlsx, csv, tsv, json, ndjson, xml, pdf, html, md, sql, parquet, zip.

| Method | Path | Notes |
|---|---|---|
| GET | /exports/sources/:key | Columns, row limit |
| POST | /exports/count | Rows the request would export |
| POST | /exports | The file; or 202 `{ jobId, filename }` when it takes over 10 seconds. A link is then emailed |
| GET | /exports/jobs/:id, /exports/jobs/:id/download | Status and file. Kept 24 hours, for the same person only |
| POST | /exports/preview | Builds the real file (first 200 rows) and returns what it contains |
| GET | /exports/preview/:token/download | The previewed file, when it was complete; otherwise 410 |

Row limits: super admin 200,000, admin 100,000, partner 50,000, student 10,000. Larger requests are refused, never cut. Every export is in the audit log.

## Scheduled reports (staff with reports.view or reports.manage; partners, own data only)
| Method | Path | Notes |
|---|---|---|
| GET | /scheduled-reports/options, /partners, /people | Choices for the builder, all under `/scheduled-reports` |
| GET / POST | /scheduled-reports | List (`search, state`) / create. `waiting` lists addresses that have not confirmed yet, `stopped` those that opted out. 409 `REPORT_LIMIT` above 20 reports for one partner |
| GET / PUT / DELETE | /scheduled-reports/:id | Deleting keeps the sent history and closes its emailed links |
| POST | /scheduled-reports/:id/state | `state`: on or off |
| POST | /scheduled-reports/:id/send-now | 429 `DAILY_LIMIT` when today's emails are used up |
| POST | /scheduled-reports/schedule | Next three send times and the final subject |
| POST | /scheduled-reports/preview | `report, kind`: email, pdf or xlsx. Works before saving |
| POST | /scheduled-reports/test | Sends to yourself |
| POST | /scheduled-reports/login-size | Rows a login history would hold |
| GET | /scheduled-reports/sends, /sends/:id, /sends/:id/pdf, /sends/:id/xlsx | History, one result per recipient |

Without sign-in, using the private link in the email:

| Method | Path | Notes |
|---|---|---|
| GET | /report-links/:token, /:token/pdf, /:token/xlsx | One send, one recipient, 30 days. Then 410, with `details.state`: closed, stopped, removed or expired; unknown 404 |
| POST | /report-links/:token/stop | Stops every report from that sender for that recipient, now and later. Works after the link has expired |
| POST | /report-links/:token/resume | Undoes the stop |
| GET / POST | /report-links/confirm/:token | Shows the question / says yes. Opening the link changes nothing |
| POST | /report-links/confirm/:token/stop | Says no for good |

A partner's report goes to the partner's own address and to people who confirmed by email. Limits: 20 new addresses and 200 emails a day for each partner, 1,000 emails a day for all staff together. Report files are deleted after 30 days.
