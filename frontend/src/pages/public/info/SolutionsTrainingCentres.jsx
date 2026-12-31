import { Repeat, Search, Tags } from 'lucide-react';
import { Compare, Facts, Figure, InfoPage, Note, Section, Split, Steps } from '@/components/site/info';
import { Button, TextLink } from '@/components/ui';

const BATCHES = [['Batch 12', 'Certificates issued', 100], ['Batch 13', 'Exams this week', 80], ['Batch 14', 'Lessons', 35], ['Batch 15', 'Awaiting payment', 0]];
const Board = () => <ul aria-hidden className="grid gap-2">{BATCHES.map(([name, stage, done]) => <li key={name} className="rounded-xl bg-surface p-3.5 text-sm"><p className="flex justify-between gap-3"><b className="font-semibold">{name}</b><span className="text-muted">{stage}</span></p><span className="mt-2.5 block h-1.5 rounded-full bg-sunken"><i className="block h-full rounded-full bg-primary" style={{ width: `${done}%` }} /></span></li>)}</ul>;

export default function SolutionsTrainingCentres() {
  return (
    <InfoPage path="/solutions/training-centres" phrase="training centres" related={['/partners/bulk-certificates', '/online-exams', '/solutions/workshops', '/partners/fees']}
      actions={<><Button to="/partners/register">Register as a partner</Button><Button to="/courses" variant="secondary">See the courses</Button></>}>
      <Section id="rhythm" title="Made for batches that overlap" phrase="overlap">
        <Split figure={<Figure caption="Four batches at different stages. With one file for each batch, each has its own order and its own list of rows."><Board /></Figure>}>
          <p>A training centre rarely has one start date. While one group sits its exam, the next is being enrolled. Give each batch its own file, with a file name you will recognise: that name stays visible in the upload history and next to the order.</p>
          <p>Small batches are fine. A file can contain a single student, as long as a price is set for that number of rows.</p>
        </Split>
      </Section>
      <Section id="cycle" title="One batch, from start to finish" phrase="start to finish">
        <Steps items={[
          { title: 'Fill in the list', text: 'One row for each student and certificate. Several courses can be in the same file.' },
          { title: 'Check, confirm, pay', text: 'You see the rows with problems and the full price first. Only what you confirm is ordered.' },
          { title: 'Teach', text: 'Students study the online lessons. For taught sessions, keep the attendance list and send it to our team.' },
          { title: 'Exam', text: 'If the course has one, students take it in the browser. Expert certificates need a passed exam; the others do not.' },
          { title: 'Hand out certificates', text: 'Each student finds the certificate in the account. You can also filter by issue date and download the whole group.' },
        ]} />
      </Section>
      <Section id="cases" title="Situations you will meet" phrase="you will meet" tone="sheet">
        <Compare caption="Common situations in a training centre" columns={['Situation', 'What to do', 'What happens']} rows={[
          ['A student books a second course', 'Use the same email address again', 'The course is added to the existing account'],
          ['A student wants the expert certificate too', 'Add a row for the same course with the type Expert', 'A course fee paid before is not charged again. The other fees of the new certificate are'],
          ['A student does not turn up', 'Nothing on the platform', 'No certificate is issued while the requirements are not met'],
          ['A student fails the exam', 'Ask the student to check the attempts used', 'The exam can be repeated until its attempts are used up or it closes'],
          ['A name was typed wrongly', 'Tell our team before certificates are issued', 'We correct it once, for all later certificates'],
          ['A batch is cancelled before payment', 'Cancel the order under Payments', 'Enrollments made only by that file are removed'],
        ]} />
      </Section>
      <Section id="keep" title="Keeping order over the years" phrase="over the years">
        <Facts items={[
          { icon: Repeat, title: 'Returning students', text: 'An email address means one person. Their earlier courses and certificates stay together.' },
          { icon: Search, title: 'Finding a certificate', text: 'Filter your list by type, status and issue date, or search for a name or an ID.' },
          { icon: Tags, title: 'Prices for your centre', text: <>A price or discount can be set for one partner, for a course, or from a certain number of rows. <TextLink to="/partners/fees">How the price is worked out</TextLink></> },
        ]} />
        <Note tone="warn" title="Attendance needs a plan">Partners cannot enter attendance themselves. Agree with us how often you will send the list, above all if the course requires a minimum attendance.</Note>
      </Section>
    </InfoPage>
  );
}
