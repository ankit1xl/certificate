import { CalendarClock, Download, FileSpreadsheet, Users } from 'lucide-react';
import { Checklist, Compare, Facts, Figure, InfoPage, Note, Section, Split } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import { Button, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';

const TERM = [
  ['Before term', 'Choose the courses with us and apply as a partner', 'Nothing to do yet'],
  ['Week 1', 'Upload one file for each department, confirm and pay', 'Emails arrive, accounts open'],
  ['During term', 'Follow progress and send attendance lists to our team', 'Lessons and taught sessions'],
  ['Exam weeks', 'Remind students to take the exam before it closes', 'Exam, if the course has one'],
  ['After term', 'Download the certificates as one ZIP file', 'Certificates are in each account'],
];
const Term = () => <ol className="grid gap-2">{TERM.map(([when, you, them]) => <li key={when} className="rounded-xl bg-surface p-3.5 text-sm"><b className="font-semibold text-primary">{when}</b><p className="mt-1">{you}</p><p className="mt-0.5 text-muted">{them}</p></li>)}</ol>;

export default function SolutionsColleges() {
  const { site } = useSite();
  return (
    <InfoPage path="/solutions/colleges" phrase="colleges" related={['/partners/guide', '/partners/bulk-certificates', '/partners/fees', '/solutions/training-centres']}
      actions={<><Button to="/partners/register">Register as a partner</Button><Button to="/contact?type=demo" variant="secondary">Request a demo</Button></>}>
      <Section id="classes" title="From a class list to enrolled students" phrase="class list">
        <Split picture="group">
          <p>Your office already has the class lists. Put the names and email addresses into our spreadsheet template, add the course and the certificate type, and upload it. Every row is checked before any student is saved.</p>
          <p>After payment, each new student receives a link to open an account. Nobody at the college has to create passwords or hand them out.</p>
        </Split>
      </Section>
      <Section id="term" title="How a term can run" phrase="term">
        <Split flip figure={<Figure label="Example" caption="First line: what the college does. Second line: what happens for the students."><Term /></Figure>}>
          <p>Upload one file for each department or section instead of one for the whole college. Each file becomes its own order, so it can be paid separately, and a late list does not hold up the others.</p>
          <p>Students who join later simply go into another file. A file as a whole is refused as a repeat only if exactly the same one was imported before.</p>
        </Split>
      </Section>
      <Section id="follow" title="What your office can see">
        <Facts items={[
          { icon: Users, title: 'Every enrollment', text: 'Course, progress, attendance and status for each student your college enrolled.' },
          { icon: Download, title: 'Lists to pass on', text: 'Students, orders and certificates can be exported, for example as an Excel or PDF file.' },
          { icon: CalendarClock, title: 'Reports by email', text: 'A daily, weekly or monthly summary to you, and to colleagues who agreed by email to receive it.' },
          { icon: FileSpreadsheet, title: 'Past uploads', text: 'Each file with its rows, its order and what was imported from it.' },
        ]} />
      </Section>
      <Section id="who" title="Who does what" tone="sheet">
        <Compare caption="Tasks of the college and of our team" columns={['Task', 'College', 'Our team']} rows={[
          ['Prepare and upload student lists', true, false], ['Create courses, lessons and exams', false, true], ['Keep the list of taught sessions', 'If your staff teach', 'If we teach'],
          ['Enter attendance on the platform', false, true], ['Correct a name, replace or revoke a certificate', 'Tells us', true], ['Download certificates', true, true],
        ]} />
      </Section>
      <Section id="know" title="Good to know before you decide" phrase="before you decide">
        <Checklist items={[
          <>Certificates name {site.organizationName || 'our organization'} as the issuer. The name of your college is not printed on them.</>,
          'Courses come from our catalogue. A course can be open to all partners or only to those it is assigned to.',
          'A student can be enrolled only once in a course. If someone else enrolled them already, that row is refused and the others go through.',
          'A student who leaves the college keeps the account and the certificates.',
        ]} />
        <Note title="Which email address?">Use one the student will still read after graduating. Certificates stay in the account, and a forgotten password can only be reset through that address.</Note>
      </Section>
      <Section id="questions" title="Questions from colleges">
        <QuestionList items={[
          ['Can several people at the college use the partner account?', 'There is one sign-in for each partner account, with the email it was registered with. Colleagues who only need figures can receive the reports by email instead.'],
          ['Can one student take two courses?', 'Yes. Add one row for each course. The student has one account with both courses in it.'],
          ['Can we ask for a course that is not in the list?', <>Yes, <TextLink to="/contact?type=partner">write to us</TextLink> with the subject, the number of students and the dates. Only our team can add courses.</>],
        ]} />
      </Section>
    </InfoPage>
  );
}
