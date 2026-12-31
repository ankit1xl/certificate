# Certification Platform

Courses, exams, certificates, partners, payments and CRM in one MERN application.

## Run it

Needs Node 20+ and MongoDB 6+.

```
npm run install:all
npm run seed        # creates the first super admin from backend/.env
npm run dev:api     # API on http://localhost:5070
npm run dev:web     # website on http://localhost:5190
```

`backend/.env` holds the configuration; `backend/.env.example` explains every variable.
The API is documented at `/api/docs`, where calls can also be tried. Only super admins can read it. Set `API_DOCS=false` to switch it off.
The first admin's email and password are `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in that file. Change the password after signing in, then clear it from the file.

## First steps after signing in as admin

1. **Settings**: organization name, logo, support email.
2. **Certificates > Templates**: wording, colours and signature for each of the three types.
3. **Courses**: add a course, its material and its certificate requirements, then publish it.
4. **Pricing & Fees**: add at least one course, certificate or per-student fee. Partners cannot confirm an upload without a price. Use 0 for free.

## Go live

For Vercel, follow [docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md). For Docker, follow [docs/DEPLOY-DOCKER.md](docs/DEPLOY-DOCKER.md). On a server of your own without either:

1. Set `NODE_ENV=production`, `APP_URL=https://your-domain` and new secrets. **QR codes contain `APP_URL`, so set the final address before issuing real certificates.**
2. `npm run build`, then `npm start`. The API serves the website from the same address. LinkedIn previews need this, because the server adds preview tags to `/verify/...` pages.
3. Put it behind HTTPS and set `TRUST_PROXY` to the number of proxies.
4. Razorpay: set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Add a webhook to `https://your-domain/api/payments/webhook` with the events `payment.captured`, `payment.failed`, `order.paid` and `refund.processed`, and put its secret in `RAZORPAY_WEBHOOK_SECRET`.
5. Email: set the `SMTP_*` variables and `MAIL_FROM` in `backend/.env`, restart the API, then run `npm run email:test -- you@your-domain` to check them. `MAIL_FROM` must be an address the mail server may send from. Until then emails are recorded but not sent. In development their text, including password links, is printed in the API console.
6. Back up MongoDB and the `STORAGE_DIR` folder.
7. Scheduled reports and links for large exports are delivered by email, so they need step 5. The process must be running at the send time; after a stop, only the latest missed report is sent, marked late. Sent report files stay in `STORAGE_DIR`.

Run one API process. Background jobs are safe to run twice, but rate limits are counted per process and files are stored on the local disk.

## Test

```
npm test       # API and business rules, on a temporary database
npm run e2e    # builds the site and drives it in Chrome, on a temporary database
```

## How it fits together

```
backend/   Express + Mongoose: routes > controllers > services > models
frontend/  React + Tailwind: pages/{public,student,partner,admin,shared,reports,exports}, components, lib
e2e/       Browser test
docs/      API reference
backend/openapi/endpoints.js   the words of /api/docs. A new route needs one line there; everything else is read from the routers
```

Rules worth knowing before changing code:

- **Certificates** are issued only by `certificateService.issueCertificate`, which checks payment, enrollment and course rules every time. A unique index allows one current certificate per student, course and type.
- **Lessons** finish only by the rules in `services/lessonRules.js`. Students get lessons only through its `studentLesson`, which leaves out the quiz answers.
- **An enrollment holds entitlements**, one per certificate type. They start as `pending` and become `active` on payment.
- **Prices** are calculated only in `pricingService.calculate`, in paise. Each order stores its full breakdown, so later price changes never affect it.
- **Payments** succeed only through `paymentService.fulfilPayment`, after a Razorpay signature and amount check or a payment recorded by staff.
- **Multi-step work** uses repeatable steps with a rollback, not MongoDB transactions, so it also runs on a standalone server. A background worker finishes anything a crash interrupted.
- **Partner and student data** is always filtered by the signed-in profile, never by an ID from the browser.
- **Lists** are read through `services/tables`, which applies permission and ownership itself. Exports, previews and the tables on screen all use it, so they cannot show different records.
- **Search** reads its own index (`services/search`). It is filled at the first start, updated with each change and checked nightly at 02:00.
- **Two notification models:** `Notification` is the email outbox, `UserNotification` is the bell in the header.
- **Scheduled reports** run with their owner's current access. One sweep a minute claims each report and period once, so nothing is sent twice.
