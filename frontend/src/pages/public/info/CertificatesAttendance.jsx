import { Checklist, Compare, Figure, InfoPage, Note, Section, Split, Steps } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import { Button, TextLink } from '@/components/ui';

const Sessions = () => (
  <div aria-hidden className="rounded-xl border border-line bg-surface p-4">
    <ol className="grid grid-cols-6 gap-2">{Array.from({ length: 12 }, (_, i) => <li key={i} className={`grid aspect-square place-items-center rounded-md text-sm font-semibold tabular-nums ${[3, 8, 10].includes(i) ? 'border border-dashed border-field text-muted' : 'bg-primary text-on-primary'}`}>{i + 1}</li>)}</ol>
    <p className="mt-4 text-sm"><b className="font-semibold">Attendance 75%</b> (9 of 12)</p>
  </div>
);

export default function CertificatesAttendance() {
  return (
    <InfoPage path="/certificates/attendance" phrase="attendance" actions={<Button to="/certificates" variant="secondary">Compare all types</Button>} related={['/solutions/workshops', '/certificates/completion', '/certificates/sample']}>
      <Section id="confirms" title="What it confirms" phrase="confirms">
        <p>That a named person attended at least the required share of the sessions of a course. It says nothing about test results, and it does not depend on online lessons.</p>
        <Checklist items={['For classes, workshops and trainings with a fixed number of sessions', 'For people who need proof that they took part', 'Without an exam or a quiz']} />
      </Section>
      <Section id="counted" title="How attendance is counted" phrase="is counted" tone="tint">
        <Split figure={<Figure caption="Twelve sessions, nine attended. With a required share of 75% this is exactly enough."><Sessions /></Figure>}>
          <p>The course sets two numbers: how many sessions there are and which share you must attend. Our team records how many sessions you attended.</p>
          <p>The attended sessions are divided by all sessions and rounded to a whole percentage. It does not matter which sessions you missed.</p>
        </Split>
        <Compare caption="Sessions needed for a required share of 75 percent" columns={['Sessions in the course', 'Needed at 75%', 'You may miss']} rows={[['1', '1', 'None'], ['4', '3', '1'], ['10', '8', '2'], ['12', '9', '3']]} />
        <p>75% is an example. The share for a course is on its page, in the line about the attendance certificate.</p>
      </Section>
      <Section id="way" title="From the session to the certificate" phrase="to the certificate">
        <Steps row items={[
          { title: 'You attend', text: 'The organizer keeps the list of who was present.' },
          { title: 'It is recorded', text: 'Our team enters your number of sessions. You see it on your course page.' },
          { title: 'It is issued', text: 'When the share is reached, the certificate can be issued, even if sessions are still to come.' },
        ]} />
        <Note>Online lessons do not count as sessions. Finishing them moves your lesson progress, not your attendance.</Note>
      </Section>
      <Section id="questions" title="Common questions"><QuestionList items={[
        ['My attendance is wrong. What can I do?', <><TextLink to="/contact">Write to us</TextLink> with the course and the dates you attended. When the number is corrected, the requirement is checked again.</>],
        ['Sessions were added to the course. Does that change my percentage?', 'Yes, it is worked out again from the new total. A certificate that has already been issued is not taken back because of it.'],
        ['Does the certificate show my percentage?', 'No. Neither the certificate nor the public check shows how many sessions you attended. In the standard wording, the certificate states that you attended the sessions of the course.'],
      ]} /></Section>
    </InfoPage>
  );
}
