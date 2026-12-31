import { FileLock2, History, KeyRound, Smartphone, Timer, UserCheck } from 'lucide-react';
import { Checklist, Compare, Facts, InfoPage, Note, Section, Split } from '@/components/site/info';
import { TextLink } from '@/components/ui';

export default function Security() {
  return (
    <InfoPage path="/security" phrase="and how" related={['/verification', '/certificates/id-and-qr-code', '/online-exams', '/about']}>
      <Section id="accounts" title="Your account" phrase="account">
        <Facts items={[
          { icon: KeyRound, title: 'Passwords are not readable', text: 'Only a scrambled form (a bcrypt hash) is stored. A new password needs at least 10 characters with a letter and a number.' },
          { icon: Timer, title: 'Guessing is slowed down', text: 'After five wrong passwords from one connection, sign-in for that email address is blocked there for up to 15 minutes.' },
          { icon: Smartphone, title: 'You see your devices', text: 'Your profile lists where you are signed in and your recent sign-ins. You can sign out a device from there.' },
          { icon: History, title: 'Links run out', text: 'A link to reset a password works once and for 30 minutes. The first link for a new account works for 7 days.' },
        ]} />
        <p>When you change your password, all other devices are signed out. “Forgot password” gives the same answer whether or not an address has an account, so it cannot be used to find out who is registered.</p>
      </Section>
      <Section id="access" title="Who can see what" phrase="see what">
        <Compare caption="Access to personal data by role" columns={['Who', 'Can see', 'Cannot see']} rows={[
          ['A learner', 'Their own courses, results and certificates', 'Anything about other learners'],
          ['A partner', 'The students it has enrolled', 'Students of other partners'],
          ['A staff member', 'The areas an administrator has opened for them', 'All other areas'],
          ['A visitor', 'The public page of a certificate whose ID they have', 'Contact details, scores, attendance and payments'],
        ]} />
        <p>Important changes by staff, such as correcting a student, revoking a certificate or refunding a payment, are written to a log with the person and the time.</p>
      </Section>
      <Section id="certificates" title="Certificates" phrase="Certificates" tone="sheet">
        <Split picture="verify" flip>
          <p>A certificate can be copied like any document, which is why it is checked against a record and not by its looks. Its ID is random and cannot be worked out from another one.</p>
          <p>The number of public checks per minute from one connection is limited, which slows down anyone who tries long lists of IDs. The PDF files themselves have no public address. Only the holder, the partner that enrolled the holder and authorized staff can download them.</p>
        </Split>
        <p>Each check is recorded with the ID, time, result, type of device and whether the ID was typed or opened by link. The internet address is only kept in scrambled form.</p>
      </Section>
      <Section id="exams" title="Exams and quizzes" phrase="quizzes">
        <Checklist items={['The correct answers are never sent to the learner’s browser.', 'The time is measured on the server, so changing the clock of a device has no effect.', 'In an exam, the questions are copied into each attempt. If one is edited later, past results do not change.', 'Exam questions are picked at random, and the number of exam attempts is limited.']} />
      </Section>
      <Section id="payments" title="Payments and files" phrase="files">
        <Facts boxed items={[
          { icon: UserCheck, title: 'Payments by partners', text: 'Where online payment is available, it runs through Razorpay. Card and bank details are entered there and not stored here. A payment only counts after our server has confirmed it with Razorpay.' },
          { icon: FileLock2, title: 'Uploaded files', text: 'The size and the content of an uploaded file are checked, not only its name. Certificates and exports have no open address: the site hands them only to someone with the right to open them. A report sent by email has its own secret link, which opens without sign-in for 30 days, so it should not be passed on.' },
        ]} />
      </Section>
      <Section id="you" title="What you can do yourself" phrase="yourself" tone="tint">
        <Checklist items={['Use a password that you use nowhere else.', 'Sign out on shared computers. If you forgot to, sign the device out from your profile.', 'Look at the web address before you type your password.', <>If something seems wrong with your account, change the password and <TextLink to="/contact">tell us</TextLink>.</>]} />
        <Note>No website can promise complete security. This page describes what the software does today.</Note>
      </Section>
    </InfoPage>
  );
}
