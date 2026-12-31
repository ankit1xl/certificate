import Setting from '../models/Setting.js';
import AppError, { notFound } from '../utils/AppError.js';
import { audit } from '../utils/audit.js';

/**
 * The legal pages. Each is off until an administrator switches it on.
 * The drafts say only what this software does. Everything it cannot know stands in [square brackets], and a text with such a place cannot be shown.
 * Format: "## " starts a section, "- " a list item, an empty line a new paragraph.
 */
const DRAFTS = {
  privacy: (name) => `This page explains which personal data ${name} processes on this website, why, and who can see it.

## Who is responsible
${name}, [full legal name and postal address of the organization]. For questions about your data, write to [email address for privacy questions].

## Data in a student account
- Your name and email address, and your phone number and address if they were entered.
- Your courses, attendance, finished lessons and certificates.
- For lessons that ask for it: when you opened a text, which parts of a video were played, and your quiz attempts.
- Your exam attempts with answers, times and results.
We use this data to run your courses and exams, to decide whether the requirements of a certificate are met, and to issue it.

## Data of partner organizations
We store the name, type, country and address of the organization, a contact person with email address and phone number, a GST number if one was given, the uploaded student lists and the orders. Applicants also send business documents: a proof of registration, a tax document and, if they wish, another document. These are stored privately. Only staff who may manage partners can open them, and each opening is recorded.

## Enquiries
When you send a form on this website, we store your name, email address, message and any phone number, organization or course you give, so that we can answer.

## Payments
Partners pay online through Razorpay, where this is available, or by bank transfer. Card details are entered at Razorpay and are not stored by us. We keep the order, the amount, the payment reference and any refunds.

## Checking a certificate
Anyone who knows the ID of a valid certificate sees the student name, the course, the type, the issue date and the issuer. For each check we store the ID, the result, the time, the browser description and a coded form of the IP address.

## Sign-ins and security
For each sign-in attempt we store the email address, the time, the IP address, the browser description and the result. This history is deleted automatically after 180 days. Changes made by staff and important actions are recorded with the name, the time and the IP address.

## Cookies and storage in your browser
After you sign in, one cookie keeps you signed in. Your browser also remembers display settings such as light or dark mode. This website uses no advertising or analytics cookies.

## Who else receives data
- The partner organization that enrolled you sees your progress and your certificates.
- Course videos can come from YouTube or Vimeo. When such a video is loaded, that service receives your IP address and browser data.
- Razorpay processes online payments.
- We use service providers for hosting and email: [names and countries of the hosting and email providers].

## How long data is kept
Data that is not deleted automatically is kept for [how long accounts, certificates, enquiries, documents and payment records are kept].

## Your rights
You can ask which data we hold about you, and ask for it to be corrected or deleted, at the address above. When an account is closed, certificates that were already issued can still be checked. [Rights and complaint body under the law that applies to you]
`,
  terms: (name) => `These terms apply to the use of this website and of the accounts on it. They are offered by ${name}, [full legal name and postal address of the organization].

## Accounts
Student accounts are created by our staff, by a partner organization or, while student registration is open, by the students themselves. An account belongs to one person. Keep your password to yourself and tell us if someone else has used your account.

## Courses and exams
An account alone does not enroll you in a course. Each course sets its own requirements, such as attendance, finished lessons or an exam. Exams have a time limit and a limited number of attempts, which are shown before you start.

## Certificates
A certificate is issued when the requirements of the course for that certificate type are met. Certificates have no end date. We can revoke a certificate, for example when it was issued by mistake or replaced after a correction. A revoked certificate shows as revoked when somebody checks it.

## Partner organizations
A partner account can be used after we approve the registration. Partners make sure that the details they upload are correct and that they may pass on the data of their students. The total is shown before an upload is confirmed. Enrollments start after payment, or at once when nothing is to be paid.

## Fair use
Do not try to reach data of other people, to get around exam rules, to change or imitate certificates, or to disturb the website. We can close an account that is used in this way.

## Availability and liability
[What you promise about availability, and how liability is limited under the law that applies to you]

## Changes and applicable law
[How changes to these terms are announced, and which law and courts apply]
`,
  refunds: (name) => `This page explains how ${name} handles cancellations and refunds. Payments on this website are made by partner organizations for their students.

## Before you pay
You see the full price of an upload before you confirm it. An order that has not been paid can be cancelled in the partner account. Nothing is charged for it.

## When a refund is possible
[In which cases you refund, for example when a course is cancelled, and within how many days it can be requested]

## How to ask for a refund
Write to [email address for refund requests] and give the order reference, which is shown in the partner account under Payments.

## How refunds are made
Our staff can refund an order in full or in part. A refund of an online payment goes back through Razorpay to the way it was paid. A refund of a bank transfer is sent by [how and to which account bank transfers are refunded]. We send the partner an email when a refund is recorded, and the order then shows the refunded amount.

## What happens to the enrollments
After a full refund, certificates that have not been issued yet are no longer included for the students of that order.

## How long it takes
[How many working days a refund takes]
`,
};
export const LEGAL_KEYS = Object.keys(DRAFTS);
/** The places in square brackets that the owner still has to fill in. */
export const openPlaces = (text) => [...new Set([...text.matchAll(/\[([^\]]+)\]/g)].map(([, place]) => place.trim()))];

const live = (settings) => LEGAL_KEYS.filter((key) => settings.legal?.[key]?.published && settings.legal[key].text);
/** Addresses of the pages that are switched on, for the footer and the sitemap. */
export const legalPaths = (settings) => live(settings).map((key) => `/${key}`);
/** Everything for the settings page. A page nobody has saved yet shows its draft. */
export const legalForStaff = (settings) => Object.fromEntries(LEGAL_KEYS.map((key) => {
  const saved = settings.legal?.[key];
  const text = saved?.text || DRAFTS[key](settings.organizationName);
  return [key, { text, published: Boolean(saved?.published), isDraft: !saved?.text }];
}));
export async function publicLegal(key) {
  const settings = await Setting.current();
  if (!live(settings).includes(key)) throw notFound('Page');
  const { text, updatedAt } = settings.legal[key];
  return { text, updatedAt };
}
export async function saveLegal(key, { text, published }, ctx) {
  const open = openPlaces(text);
  if (published && open.length) throw new AppError(422, `Fill in the open places first: ${open.join('; ')}`, { code: 'OPEN_PLACES', details: { text: `${open.length} open ${open.length === 1 ? 'place' : 'places'} in square brackets` } });
  const settings = await Setting.current();
  const before = settings.legal?.[key]?.published ?? false;
  await Setting.updateOne({ _id: 'main' }, { $set: { [`legal.${key}`]: { text, published, updatedAt: new Date() } } });
  await audit(ctx, 'settings.legal', 'Setting', 'main', { summary: `${key}: ${published ? 'shown on the website' : 'not shown'}`, before: { published: before }, after: { published } });
}
