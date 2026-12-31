import { Award, BookOpen, ClipboardCheck, ListChecks } from 'lucide-react';
import { Checklist, Compare, Facts, Figure, InfoPage, Note, Section, Split, Steps } from '@/components/site/info';
import { Button, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';

const COURSES = [['Course one', 'Completed', 100], ['Course two', '6 of 8 lessons', 75], ['Course three', '1 of 5 lessons', 20]];
/** Invented contents, so screen readers skip it; the caption says what it shows. */
const Overview = () => (
  <div aria-hidden className="grid gap-3">
    <ul className="grid grid-cols-3 gap-2 text-center text-xs sm:text-sm">{[['3', 'Courses'], ['1', 'Exam waiting'], ['2', 'Certificates']].map(([n, name]) => <li key={name} className="rounded-xl bg-surface px-1 py-3"><b className="site-display block text-2xl">{n}</b>{name}</li>)}</ul>
    <ul className="rounded-xl bg-surface px-4 py-1">{COURSES.map(([name, note, done]) => <li key={name} className="py-3 text-sm not-first:border-t not-first:border-line"><p className="flex justify-between gap-3"><b className="font-semibold">{name}</b><span className="text-muted">{note}</span></p><span className="mt-2 block h-1.5 rounded-full bg-sunken"><i className="block h-full rounded-full bg-primary" style={{ width: `${done}%` }} /></span></li>)}</ul>
  </div>
);

export default function SolutionsLearners() {
  const { site } = useSite();
  const open = site.allowStudentRegistration;
  return (
    <InfoPage path="/solutions/learners" phrase="learners" related={['/learning', '/online-exams', '/certificates/share', '/help/learners']}
      actions={<><Button to="/courses">Browse courses</Button>{open && <Button to="/register" variant="secondary">Create account</Button>}</>}>
      <Section id="account" title="Everything you study in one place" phrase="one place">
        <Split figure={<Figure caption="The overview of a learner account: courses with their progress, exams that can be taken now, and certificates."><Overview /></Figure>}>
          <p>Your account belongs to your email address, not to one course. If a college enrolls you this year and our team adds another course next year, both appear in the same account, next to the certificates you already have.</p>
          <p>You can sign in from a phone or a computer. Lessons, exams and certificates all open in the browser, so there is nothing to install.</p>
        </Split>
      </Section>
      <Section id="join" title="Two ways to get into a course" phrase="Two ways">
        <Compare caption="How learners are enrolled" columns={['Question', 'Your institution enrolls you', 'You ask us directly']} rows={[
          ['Who starts', 'Your college, training centre or employer uploads its student list', 'You send a message from the course page'],
          ['Your account', 'Made for the email address on that list', open ? 'You can create it beforehand, or we make it' : 'We make it when you are enrolled'],
          ['Who pays', 'The institution, in one order for the group', 'Agree this with us. A learner account has no online payment'],
          ['When it opens', 'After the institution’s order is paid, or at once if nothing is due', 'As soon as our team has enrolled you'],
        ]} />
        <p>In both cases you receive an email naming the course. The link to choose a password comes once, when your account is set up. If you no longer have it, use “Forgot password” on the sign-in page.</p>
      </Section>
      <Section id="day" title="What you can do there">
        <Facts boxed items={[
          { icon: BookOpen, title: 'Work through lessons', text: 'Texts, links and videos at your own pace. Some courses ask for a set order, a quiz or enough watching time.' },
          { icon: ListChecks, title: 'See what is missing', text: 'Each course page lists, for every certificate in your enrollment, the requirements you have not met yet.' },
          { icon: ClipboardCheck, title: 'Take exams', text: 'You see the time, the pass mark and the attempts you have used before you begin.' },
          { icon: Award, title: 'Collect certificates', text: 'Download the PDF, share the check page or add the certificate to your LinkedIn profile.' },
        ]} />
      </Section>
      <Section id="first" title="Before your first lesson" phrase="first lesson" tone="tint">
        <Steps items={[
          { title: 'Check how your name is spelled', text: 'It is printed on every certificate, and only our team can change it. A correction now is easier than a replacement later.' },
          { title: 'Use an address you will keep', text: 'Password links and certificate messages go to the email of your account. A college or work address may stop working when you leave.' },
          { title: 'Read the certificate rules of the course', text: <>They are on the public page of each <TextLink to="/courses">course</TextLink>: the share of sessions, the share of the material, or an exam.</> },
        ]} />
      </Section>
      <Section id="not" title="What an account does not do">
        <Checklist not items={['It does not enroll you in a course by itself.', 'It does not let you change your name or your attendance.', 'It does not show your progress or scores to other learners.']} />
        <Note>Enrolled by an institution? It can see your contact details, and your progress, attendance and certificates for the courses it enrolled you in. Its reports can also include exam results and when you signed in.</Note>
      </Section>
    </InfoPage>
  );
}
