import { Compare, Figure, InfoPage, LinkRows, Note, Section, Split } from '@/components/site/info';
import { SamplePaper } from '@/components/site/Miniatures';
import { Button, TextLink } from '@/components/ui';

export default function Certificates() {
  return (
    <InfoPage path="/certificates" phrase="compared" actions={<><Button to="/courses">Find a course</Button><Button to="/certificates/sample" variant="secondary">See a sample</Button></>} related={['/certificates/id-and-qr-code', '/certificates/share', '/certificates/corrections']}>
      <Section id="compare" title="What each type stands for" phrase="stands for">
        <p>A course can offer one, two or all three types. The values marked “set by the course” are on the course page.</p>
        <Compare caption="Attendance, completion and expert certificates compared" columns={['Detail', 'Attendance', 'Completion', 'Expert']} rows={[
          ['It confirms', 'You were present', 'You finished the course', 'You finished the course and passed its exam'],
          ['Attended sessions', 'A share set by the course', 'Only if the course asks for it', 'Only if the course asks for it'],
          ['Finished lessons', false, 'A share set by the course', 'A share set by the course'],
          ['Exam', false, false, 'Pass mark set by the exam'],
          ['Own ID and QR code', true, true, true],
          ['Can be checked by anyone', true, true, true],
          ['End date', 'None', 'None', 'None'],
        ]} />
      </Section>
      <Section id="which" title="Which one is right for you" phrase="right for you">
        <Split figure={<Figure label={null} caption="All types carry the same details. The title and the sentence under the name say which type it is."><SamplePaper type="expert" /></Figure>}>
          <p>You need proof that you took part, for example in a workshop: <TextLink to="/certificates/attendance">attendance</TextLink>.</p>
          <p>You want to show that you worked through the whole course: <TextLink to="/certificates/completion">completion</TextLink>.</p>
          <p>Someone wants to know whether you understood the subject: <TextLink to="/certificates/expert">expert</TextLink>, because it is the only type that depends on an exam.</p>
          <p>If your employer or college asked for a certificate, ask them which type they accept. That decision is theirs.</p>
        </Split>
      </Section>
      <Section id="issued" title="When a certificate is issued" phrase="issued" tone="sheet">
        <p>Two things must come together. The type has to be part of your enrollment, and every requirement for that type has to be met. Your course page lists each certificate you can earn with whatever is still open, such as “Attendance is 60%, 75% is required”.</p>
        <p>When nothing is open any more, the certificate is issued automatically or by our team, depending on how the site is set up. In the second case your course page says that the requirements are met and our team will issue it.</p>
        <Note>The types are independent. If your enrollment includes attendance and completion, you can receive the first while you are still working on the second.</Note>
      </Section>
      <Section id="details" title="Each type in detail">
        <LinkRows items={['/certificates/attendance', '/certificates/completion', '/certificates/expert', '/certificates/sample']} />
      </Section>
    </InfoPage>
  );
}
