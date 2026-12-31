import { Compare, InfoPage, Note, Section, Split, Steps } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import { Button, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';

const steps = (open) => [
  { title: 'Ask to join a course', text: <>Every open course has <TextLink to="/courses">its own page</TextLink> with the lessons, the certificates it offers and what each of them requires. Send a message from that page, or let your college or company enroll you. {open ? 'You can also create an account first, but an account alone does not enroll you.' : 'Accounts are created for you, so there is nothing to register beforehand.'}</> },
  { title: 'Set your password', text: 'When your account is created, you receive an email with a link to choose a password. The link works for 7 days. After that, “Forgot password” on the sign-in page sends you a new one.' },
  { title: 'Work through the lessons', text: <>Lessons are texts, videos or links, some with a short quiz. Your course page shows how many you have finished and, if the course has sessions, how many you attended. <TextLink to="/learning">What lessons look like</TextLink></> },
  { title: 'Take the exam, if there is one', text: <>Only the expert certificate depends on an exam. It runs in the browser with a time limit and a set pass mark. <TextLink to="/online-exams">How exams work</TextLink></> },
  { title: 'Receive the certificate', text: 'For each certificate in your enrollment, the course page lists what is still missing. Once the list is empty, the certificate is issued, either at once or by our team. You find it in your account and get an email with its ID.' },
  { title: 'Let others check it', text: <>Send the PDF or the verification link. Anyone can look the certificate up on the <TextLink to="/verify">verification page</TextLink> without an account.</> },
];

export default function HowItWorks() {
  const { site } = useSite();
  const open = site.allowStudentRegistration;
  return (
    <InfoPage path="/how-it-works" phrase="from joining to certificate" actions={<><Button to="/courses">Browse courses</Button><Button to="/certificates" variant="secondary">Compare the certificates</Button></>} related={['/learning', '/online-exams', '/certificates', '/verification']}>
      <Section id="steps" title="Six steps, in order" phrase="in order"><Steps items={steps(open)} /></Section>
      <Section id="who" title="Who does what" phrase="what">
        <p>Three sides are involved. This is who takes care of which part.</p>
        <Compare caption="Tasks of the learner, the partner and our team" columns={['Task', 'You as a learner', 'Your college or company', 'Our team']} rows={[
          ['Enrollment', 'Ask from the course page', 'Uploads its own students', 'Enrolls you, or confirms the payment of a partner'],
          ['Lessons and exams', 'Study and answer', 'Sees the progress of its own students', 'Prepares the courses, lessons and exams'],
          ['Attendance', 'Attend the sessions', false, 'Records how many sessions you attended'],
          ['Certificate', 'Download and share it', 'Can download those of its own students', 'Sets the rules, corrects or withdraws a certificate'],
        ]} />
      </Section>
      <Section id="two-ways" title="Joining on your own or through an institution" phrase="or through an institution">
        <Split picture="group">
          <p><strong>On your own.</strong> Write to us from the course page. Our team answers your questions and enrolls you.</p>
          <p><strong>Through your college or company.</strong> A registered partner uploads a list with your name and email address. Your enrollment starts once the partner’s order is paid, or at once if nothing is due, and you receive an email.</p>
          <p>The lessons, exams and rules are the same either way. If you already have an account under the same email address, the new course is added to it.</p>
        </Split>
      </Section>
      <Section id="time" title="How long it takes" phrase="takes">
        <p>That depends on the course. Its page shows the level and, where given, the number of hours. You study when it suits you, unless the course has live sessions or an exam with opening and closing dates.</p>
        <Note title="Check your name early">Your name is printed on the certificate exactly as it stands in your profile. If it is misspelled, <TextLink to="/contact">tell us</TextLink> before you finish, because a certificate that has been issued can only be <TextLink to="/certificates/corrections">replaced, not edited</TextLink>.</Note>
      </Section>
      <Section id="questions" title="Common questions"><QuestionList items={[
        ['Do I need to install anything?', 'No. Lessons, exams and certificates open in a web browser on a phone, tablet or computer. The certificate itself is a PDF file.'],
        ['Can I take several courses?', 'Yes. Each course is a separate enrollment with its own progress and certificates, and all of them are listed in the same account.'],
        ['Can I get more than one certificate for a course?', <>Yes, if the course offers several types and your enrollment includes them. <TextLink to="/certificates">See how they differ</TextLink>.</>],
      ]} /></Section>
    </InfoPage>
  );
}
