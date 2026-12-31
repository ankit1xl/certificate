// Every question of the help pages. Answers are plain text, so the help search can look through them.
// The facts come from backend/services; change the answer when the rule changes.
const q = (id, question, answer, ...links) => ({ id, question, answer, links });

const learners = (site) => [
  { id: 'account', title: 'Account and sign-in', items: [
    q('get-account', 'How do I get an account?', `${site.allowStudentRegistration ? 'You can create one yourself with your name and email. If' : 'Accounts are created by our team or by your institution. When'} your institution enrolls you, an account is made for your email address. Either way you receive an email with a link to choose your password.`, ...(site.allowStudentRegistration ? [['/register', 'Create an account']] : [['/contact', 'Ask how to enroll']])),
    q('link-expired', 'The link to set my password no longer works', 'The first link works for 7 days. After that, choose "Forgot password" on the sign-in page and enter the same email address. The new link works for 30 minutes and can be used once.', ['/forgot-password', 'Get a new link']),
    q('no-email', 'I did not receive an email', 'Look in the spam folder first. Then check that you are using the address your institution gave us: the message goes only there. If your institution uploaded you, the email is sent once its order has been paid. You can request a password link at most 3 times an hour.', ['/contact', 'Ask us to check']),
    q('locked-out', 'Why does it say "Too many failed attempts"?', 'After 5 wrong passwords in 15 minutes, sign-in is paused for that email on your connection. Wait 15 minutes, or set a new password with "Forgot password", which clears the pause.'),
    q('devices', 'How do I sign out a device I no longer use?', 'Open Profile in your account. It lists the devices that are signed in, and each can be signed out on its own. Changing your password signs out every other device.'),
  ] },
  { id: 'courses', title: 'Courses and lessons', items: [
    q('join-course', 'How do I join a course?', 'Open the course page and send a message from there. Our team or your institution then enrolls you. An account alone does not enroll you in a course.', ['/courses', 'See the courses']),
    q('pay-myself', 'Can I pay for a course online as a learner?', 'No. There is no payment in a learner account. Orders are paid by partner institutions, and our team can enroll people directly. Ask us about the course you want.', ['/contact', 'Contact us']),
    q('lesson-locked', 'Why is a lesson locked?', 'Some courses have to be followed in order. A lesson then opens when the one before it is finished. Lessons you have already finished stay open.', ['/learning', 'How lessons work']),
    q('video-not-done', 'I watched the video. Why is the lesson not finished?', 'Where a course checks watching, at least 90% of the video has to be played. Parts you skip do not count, and playing faster than double speed does not count in full. The lesson page shows the percentage so far and finishes by itself.'),
    q('quiz-again', 'I got a quiz question wrong. Can I try again?', 'Yes. Every answer has to be right to finish the lesson. After a miss you can try again after 60 seconds, as often as you need.'),
  ] },
  { id: 'exams', title: 'Exams', items: [
    q('close-exam', 'What happens if I close the page during an exam?', 'The clock keeps running, but the answers you chose are already saved. Open the exam again and continue with the time that is left. When the time is over, the exam is sent in automatically.', ['/online-exams', 'How online exams work']),
    q('exam-attempts', 'How often can I take an exam?', 'Each exam has its own number of attempts. The Exams page in your account shows how many you have used, the time allowed and the pass mark.'),
    q('exam-blocked', 'Why can I not start my exam?', 'The Exams page gives the reason: it has not opened yet, it has closed, the course must be completed first, or no attempts are left.'),
  ] },
  { id: 'my-certificates', title: 'Your certificates', items: [
    q('when-certificate', 'When do I get my certificate?', 'When every requirement is met. The course page in your account lists what is still missing for each certificate. Normally the certificate is then issued by itself; if you see "Requirements met. Our team will issue it", a person does it.', ['/certificates', 'Compare the types']),
    q('attendance-wrong', 'My attendance looks wrong', 'Attendance is entered by our team, not by you or automatically. Tell your trainer or write to us with the course and the dates you attended. Once the number is corrected, the certificate rules are checked again.', ['/contact', 'Contact us']),
    q('wrong-name', 'My name is wrong on the certificate', 'You cannot change your name yourself, because it is printed on certificates. Write to us with the certificate ID and the correct spelling. We correct the name and issue a replacement with a new ID; the old certificate then shows as revoked.', ['/certificates/corrections', 'How corrections work']),
    q('lost-file', 'I lost my certificate file', 'Sign in and open My Certificates. The PDF can be downloaded again at any time while the certificate is valid.', ['/login', 'Sign in']),
    q('expiry', 'Does my certificate expire?', 'No. Certificates have no end date. One stays valid unless it is revoked or replaced.'),
    q('linkedin', 'How do I add it to LinkedIn?', 'Next to each valid certificate in your account there are two buttons: one shares the verification page as a post, the other adds the certificate to your profile with its name, date and ID filled in.', ['/certificates/share', 'Ways to share']),
  ] },
];

const partners = (site) => [
  { id: 'joining', title: 'Joining', items: [
    q('who-partner', 'Who can become a partner?', 'Organizations that want to enroll a group: colleges, schools, training centres, companies, non-profits and government bodies. Our team reviews each application and its documents before the account opens.', ['/partners/register', 'Send an application']),
    q('after-apply', 'What happens after I apply?', 'You receive an email that the application arrived, and another with the decision. You can sign in only after approval. If it is declined and a reason was recorded, the email includes it.'),
    q('partner-documents', 'Which documents do I need to register?', 'Choose your country in the form and it lists them. Proof that your organization is registered is always needed. Some countries also need a tax document, in India the business PAN card. One more supporting document can be added if you wish.', ['/partners/guide', 'Prepare your application']),
    q('document-files', 'In which format do I send the documents?', `As PDF, PNG or JPEG files.${site.maxUploadMb ? ` Together they can have at most ${site.maxUploadMb} MB.` : ' The form shows the size limit for all files together.'} If a scan is too large, save the PDF in a smaller size or send a clear photo.`),
    q('document-access', 'Who can see our documents?', 'Only staff who manage partners can open them, and each time a document is opened this is recorded. They are not shown in your partner account or anywhere on the public site.'),
    q('gst', 'Do I need a GST number?', 'No. The registration form asks for it only in India, and even there it is optional. If you enter one, it must be a valid 15-character number. You can add it later under Profile.'),
    q('registration-fee', 'Is there a registration fee?', 'Only if one is set at the time you are approved. It then appears on your dashboard and has to be paid before your first import.', ['/partners/fees', 'How fees work']),
    q('change-org-name', 'Can I change my organization details?', 'You can change the contact person, phone, address, type and GST number under Profile. Our team can correct the organization name, so write to us about that. The sign-in email stays the one you registered with.', ['/contact', 'Contact us']),
  ] },
  { id: 'files', title: 'Files and imports', items: [
    q('columns', 'Which columns does the spreadsheet need?', 'Student Name, Email, Phone, Course and Certificate Type. All five headings must be in the first row. The phone cells may stay empty. The order of the columns does not matter.', ['/partners/bulk-certificates', 'Columns and checks']),
    q('two-certificates', 'How do I register one student for two certificates?', 'Use two rows with the same name and email, one for each certificate type. A course fee, where there is one, is charged once for that student and course.'),
    q('rows-problems', 'Some rows have problems. Do I have to fix the whole file?', 'No. You can import the rows that are ready and leave out the others. Download the error report, correct those rows and upload them as a new file.'),
    q('course-not-found', 'It says my course was not found', 'Enter the course code or the exact title as listed in the second sheet of the template. If it is right and still refused, the course is not published or not open to your organization.', ['/contact', 'Ask about a course']),
    q('same-file', 'Why can I not upload the same file twice?', 'A file that was already imported is recognised, so nobody is registered or charged twice by accident. If something changed, save the changed rows as a new file.'),
    q('registered-name', 'The preview says a registered name will be used', 'That email already belongs to a student under another spelling. The certificate will show the registered name, not the one in your file. If the registered name is wrong, tell us before the certificate is issued.'),
  ] },
  { id: 'orders', title: 'Orders and payment', items: [
    q('when-pay', 'When do I pay?', 'After you confirm an import. Checking a file costs nothing and saves no students. The full price is shown before you confirm.', ['/partners/guide', 'See each step']),
    q('pay-how', 'How can I pay?', site.supportEmail ? `Orders have a Pay button for online payment, which works when online payment is set up on this site. To pay by bank transfer, write to ${site.supportEmail} with the order number. Our team records the transfer, and the order is then paid.` : 'Orders have a Pay button for online payment, which works when online payment is set up on this site. To pay another way, contact us with the order number. Our team can record a bank transfer.', ['/contact', 'Contact us']),
    q('payment-failed', 'My payment failed', 'The order stays open. Open it under Payments and try again. If your bank is still confirming, the page says so and the status changes on its own.'),
    q('cancel-order', 'Can I cancel an order?', 'Yes, an order for an upload can be cancelled while it is unpaid. The registration fee can only be cancelled by our team. The students and enrollments that came only from that import are removed, and you can upload the file again later. For a paid order, write to us.', ['/contact', 'Contact us']),
    q('refund', 'Can I get a refund?', 'Our team decides about refunds and can return all or part of a paid order. Write to us with the order number and the reason. You receive an email when a refund is made. After a full refund, the certificates that order paid for are no longer included.', ['/partners/fees', 'Cancelling and refunds']),
    q('price-change', 'What if prices change after I confirm?', 'The order keeps its amount. Each order stores the prices it was calculated with, so a later change affects only new imports.'),
  ] },
  { id: 'after-import', title: 'Students and certificates', items: [
    q('told-when', 'When are my students told?', 'When the order is paid, or at once if nothing is due. New students receive a link to choose a password, and each newly enrolled student receives an email naming the course.'),
    q('see-progress', 'Can I see how my students are doing?', 'Yes. The Students page shows progress and attendance as percentages, the certificate types and the status of each enrollment. You see only enrollments made by your own organization.'),
    q('record-attendance', 'Can I enter attendance myself?', 'No. Attendance is entered by our team. Agree with us beforehand how you will send the attendance list.', ['/solutions/workshops', 'Attendance at events']),
    q('download-all', 'Can I download all certificates at once?', 'Yes, as one ZIP file with up to 500 valid certificates. For more, narrow the list by type or date and download in parts.'),
    q('partner-wrong-name', 'A certificate shows the wrong name', 'Send us the certificate ID and the correct name. Our team corrects the student record and issues a replacement with a new ID. The first certificate then shows as revoked.', ['/certificates/corrections', 'How corrections work']),
  ] },
];

const checking = () => [
  { id: 'doing-a-check', title: 'Doing a check', items: [
    q('how-check', 'How do I check a certificate?', 'Type its ID on the verification page, or scan its QR code with a phone camera. Both show the same answer. It is free and needs no account.', ['/verify', 'Check a certificate']),
    q('where-id', 'Where do I find the certificate ID?', 'It is printed on the certificate. It starts with CERT, followed by the year and eight letters and numbers, in the form CERT-2026-XXXXXXXX.', ['/certificates/id-and-qr-code', 'About the ID and QR code']),
    q('id-typing', 'Is it a zero or the letter O?', 'It is a zero. The random part never contains the letters I, L, O or U, because they are easily misread. Capital and small letters make no difference, but the dashes are needed.'),
    q('no-code', 'I only have a photo or a printed copy', 'That is enough if the ID can be read. Type it in. The answer comes from our records, not from the paper or the picture.'),
    q('many-checks', 'I have many certificates to check', 'Check them one at a time. There is a limit of 20 checks a minute from one connection; if you reach it, wait a minute and go on.'),
  ] },
  { id: 'results', title: 'Reading the result', items: [
    q('valid-means', 'What does "Verified" tell me?', 'That a certificate with this ID was issued here and has not been withdrawn. Compare the student name, course, type and date on the page with the document you were given. They have to match.', ['/verification', 'The three results']),
    q('details-differ', 'The certificate is valid, but the details are different', 'Do not accept the document. A real ID can be copied onto a changed certificate, and the record on our page is the one that counts. Ask the person for the original or tell us.', ['/contact', 'Report it']),
    q('revoked-means', 'What does "Revoked" mean?', 'The certificate was issued and later withdrawn, so it should not be accepted. It may have been replaced, for example after a name correction. Ask the holder whether there is a newer certificate.'),
    q('not-found', 'It says the certificate was not found', 'Check the ID for typing mistakes first, most of all the dashes and zeros. If it is right, the certificate was not issued here.'),
  ] },
  { id: 'privacy', title: 'Privacy', items: [
    q('what-shown', 'What personal details does a check show?', 'For a valid certificate: the name, course, type, issue date and issuer. Email address, phone number, exam scores and attendance are never shown. For a revoked certificate the name and course are left out too.', ['/security', 'How data is protected']),
    q('holder-told', 'Is the certificate holder told that I checked?', 'No message is sent. Each check is recorded with the ID, the time, the result and the type of browser, so our team can look into problems. Your internet address is stored only in a scrambled form.'),
    q('by-name', 'Can I search by the name of a person?', 'No. A check always starts from an ID, so nobody can look up who holds a certificate.'),
  ] },
];

const PAGES = [['/help/learners', 'Learners', learners], ['/help/partners', 'Partners', partners], ['/help/verification', 'Checking a certificate', checking]];

/** [{ path, name, groups: [{ id, title, items: [{ id, question, answer, links: [[path, label]] }] }] }] */
export const helpPages = (site) => PAGES.map(([path, name, build]) => ({ path, name, groups: build(site) }));
export const helpGroups = (path, site) => PAGES.find(([p]) => p === path)[2](site);

const words = (text) => text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) ?? [];
/** Items holding every word of `text` (or a word that starts with it), those with the words in the question first. */
export function searchHelp(pages, text) {
  const asked = words(text);
  if (!asked.length) return [];
  const all = pages.flatMap((page) => page.groups.flatMap((group) => group.items.map((item) => ({ ...item, path: page.path, group: group.id, from: `${page.name}, ${group.title}` }))));
  const holds = (list) => asked.filter((w) => list.some((x) => x.startsWith(w))).length;
  return all.map((item) => { const title = holds(words(item.question)); return { item, title, both: holds(words(`${item.question} ${item.answer}`)) }; })
    .filter((x) => x.both === asked.length).sort((a, b) => b.title - a.title).map((x) => x.item);
}
