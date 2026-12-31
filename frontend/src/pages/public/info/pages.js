import { Award, BadgeCheck, BookOpen, Briefcase, Building2, CalendarCheck, CircleHelp, ClipboardCheck, FileSpreadsheet, GraduationCap, Info, Layers, ListChecks, Lock, PencilLine, QrCode, Receipt, Route, ScanLine, School, SearchCheck, Share2, Users, UserRound } from 'lucide-react';

/**
 * Every information page of the public site. The routes, the menu, the footer, related links, page titles and the sitemap all come from here.
 * The page itself is a file in this folder, named after its path: /help/learners is HelpLearners.jsx. A test fails when one of the two is missing.
 * `menu` is one line for the menu, `title` the heading of the page, `description` the summary for search engines, at most 155 characters.
 */
const group = (name, pages) => pages.map(([path, label, icon, menu, title, description]) => ({ path, group: name, name: label, menu, title, description, icon }));

export const PAGES = [
  ...group('Learn', [
    ['/how-it-works', 'How it works', Route, 'From joining a course to a certificate', 'How it works, from joining to certificate', 'Join a course, study the lessons, meet its requirements and receive a certificate that anyone can check. Each step explained in order.'],
    ['/learning', 'Lessons', BookOpen, 'Text, video, quizzes and progress', 'What learning on this site is like', 'Text and video lessons, quizzes, lesson order and progress: what a lesson looks like and what has to happen before it counts as finished.'],
    ['/online-exams', 'Online exams', ClipboardCheck, 'Timer, attempts, saving and results', 'How online exams work', 'How an online exam starts, how the timer and the attempts work, when answers are saved and what you see in the result.'],
  ]),
  ...group('Certificates', [
    ['/certificates', 'Compare the types', Layers, 'Attendance, completion and expert', 'Three certificates, compared', 'Attendance, completion and expert certificates side by side: what each one confirms, what it requires and when it is issued.'],
    ['/certificates/attendance', 'Attendance', CalendarCheck, 'For the sessions you attended', 'The attendance certificate', 'What an attendance certificate confirms, how attendance is counted and when the certificate is issued.'],
    ['/certificates/completion', 'Completion', ListChecks, 'For finishing the course', 'The completion certificate', 'What a completion certificate confirms, which lessons and attendance it can require and when it is issued.'],
    ['/certificates/expert', 'Expert', GraduationCap, 'For finishing the course and passing its exam', 'The expert certificate', 'What an expert certificate confirms, how the exam decides it and what else a course can require.'],
    ['/certificates/sample', 'Sample certificate', Award, 'What each part means', 'A sample certificate, explained', 'A sample certificate with every part explained: name, course, date, certificate ID, QR code and signature.'],
    ['/certificates/id-and-qr-code', 'ID and QR code', QrCode, 'How a certificate is identified', 'The certificate ID and its QR code', 'Where the certificate ID and the QR code are, how the ID is made up and what opens when you scan the code.'],
    ['/certificates/corrections', 'Corrections', PencilLine, 'Wrong name, reissue, revoked', 'Correcting a certificate', 'What to do when a certificate shows a wrong name, how a replacement is issued and why the earlier certificate then shows as revoked.'],
    ['/certificates/share', 'Download and share', Share2, 'PDF, link and LinkedIn', 'Downloading and sharing your certificate', 'Download the PDF of your certificate, send its verification link or add it to your LinkedIn profile.'],
  ]),
  ...group('Verify', [
    ['/verification', 'How checking works', SearchCheck, 'The three results and what to do', 'How a certificate check works', 'How to check a certificate by ID or QR code, what valid, revoked and not found mean, and what to do with each result.'],
    ['/verification/employers', 'For employers', Briefcase, 'Checking the certificates of applicants', 'Checking the certificates of applicants', 'A short routine for employers: check an applicant’s certificate, compare the details and handle a result that does not match.'],
    ['/security', 'Security', Lock, 'What is protected and how', 'What is protected, and how', 'How accounts, exams, payments and certificates are protected on this platform, and what a public check does and does not show.'],
  ]),
  ...group('Solutions', [
    ['/solutions/learners', 'Learners', UserRound, 'Your courses and certificates in one account', 'For learners', 'What learners can do with one account: follow courses, take exams, and download and share their certificates.'],
    ['/solutions/colleges', 'Colleges', School, 'Enroll whole classes from a spreadsheet', 'For colleges and universities', 'How a college enrolls whole classes from one spreadsheet, follows the students and receives their certificates.'],
    ['/solutions/training-centres', 'Training centres', Building2, 'Batches, exams and certificates', 'For training centres', 'How a training centre runs one batch after another: students from a spreadsheet, exams online and certificates in one place.'],
    ['/solutions/companies', 'Companies', Users, 'Training records for your staff', 'For companies', 'How a company enrolls its staff in courses, sees who has finished and keeps certificates that can be checked later.'],
    ['/solutions/workshops', 'Workshops', ScanLine, 'Attendance certificates for events', 'For workshops and events', 'Attendance certificates for workshops and events: how sessions are counted and how participants receive a certificate.'],
  ]),
  ...group('Partners', [
    ['/partners', 'Partner programme', BadgeCheck, 'Who it is for and what is included', 'The partner programme', 'Who can become a partner, what the partner account includes and what happens between registration and the first certificates.'],
    ['/partners/bulk-certificates', 'Bulk certificates', FileSpreadsheet, 'Spreadsheet columns, checks and limits', 'Certificates for a whole batch', 'Which columns the student spreadsheet needs, what is checked before any student is saved and which limits apply to one file.'],
    ['/partners/fees', 'Fees', Receipt, 'How the price of a batch is worked out', 'How the price is worked out', 'Which parts the price of a batch can have, when you see the total and how a batch is paid.'],
    ['/partners/guide', 'First batch guide', ListChecks, 'From registration to certificates', 'Your first batch, step by step', 'A step-by-step guide for new partners: register, prepare the spreadsheet, check the preview, pay and follow the students.'],
  ]),
  ...group('Help', [
    ['/help', 'All questions', CircleHelp, 'Search every answer on this site', 'Help', 'Search the questions and answers for learners, partners and anyone who checks a certificate.'],
    ['/help/learners', 'Help for learners', GraduationCap, 'Account, lessons, exams, certificates', 'Help for learners', 'Answers for learners about signing in, lessons, exams and certificates.'],
    ['/help/partners', 'Help for partners', Building2, 'Uploads, payments and students', 'Help for partners', 'Answers for partners about registration, uploads, payments and the certificates of their students.'],
    ['/help/verification', 'Help with checking', SearchCheck, 'IDs, QR codes and results', 'Help with checking a certificate', 'Answers about certificate IDs, QR codes and what to do when a check does not show what you expected.'],
  ]),
  ...group('Company', [
    ['/about', 'About', Info, 'What the platform is and how it works', 'About this platform', 'What this platform does, who uses it and how courses, exams, certificates and public checks belong together.'],
  ]),
];

/** The page with this path. A wrong path stops at once instead of making a dead link. */
export function infoPage(path) {
  const found = PAGES.find((p) => p.path === path);
  if (!found) throw new Error(`No information page has the path ${path}`);
  return found;
}
/** /help/learners becomes HelpLearners */
export const fileName = (path) => path.split(/[/-]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');
