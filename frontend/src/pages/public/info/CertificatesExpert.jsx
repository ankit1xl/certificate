import { CircleCheck, Plus } from 'lucide-react';
import { Checklist, Compare, InfoPage, Note, Section, Split } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import { Button, TextLink } from '@/components/ui';

const PARTS = [['The course is completed', 'The same requirement as for the completion certificate: the lessons and, where the course sets one, the minimum attendance.'], ['The exam is passed', 'One attempt that reaches the pass mark. If a course has several exams, only one is set as the exam for this certificate. Ask us if you are not sure which.']];

export default function CertificatesExpert() {
  return (
    <InfoPage path="/certificates/expert" phrase="expert" actions={<Button to="/online-exams">How exams work</Button>} related={['/online-exams', '/certificates/completion', '/certificates/sample']}>
      <Section id="conditions" title="Two conditions, both needed" phrase="both needed">
        <div className="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
          {PARTS.map(([title, text], i) => [
            i > 0 && <Plus key="plus" aria-hidden className="size-7 self-center justify-self-center text-muted" />,
            <div key={title} className="rounded-2xl border border-line bg-surface p-5"><h3 className="flex items-center gap-2"><CircleCheck aria-hidden className="size-5 shrink-0 text-good" />{title}</h3><p className="mt-2 text-muted">{text}</p></div>,
          ])}
        </div>
        <p>In the standard wording, the certificate states both: that the holder completed the course and passed the expert examination.</p>
      </Section>
      <Section id="order" title="Exam first or lessons first" phrase="lessons first">
        <Split picture="learn">
          <p>That depends on the exam. Some open only after the course is completed. Their card then says “Complete the course first”.</p>
          <p>Others can be taken before the course is finished, within their opening and closing dates if they have any. If you pass such an exam early, the result is kept, and the certificate follows when the course is completed too.</p>
          <p>It is usually wiser to finish the lessons first, because the number of attempts is limited.</p>
        </Split>
      </Section>
      <Section id="after" title="After the exam" phrase="the exam">
        <Compare caption="What happens after an exam attempt" columns={['Situation', 'What happens']} rows={[
          ['Passed, course completed', 'All requirements are met and the certificate can be issued.'],
          ['Passed, course not completed', 'The pass is kept. Your course page lists what is left.'],
          ['Not passed, attempts left', 'You can try again when you are ready. The questions are picked again.'],
          ['Not passed, no attempts left', <>The expert certificate stays open. <TextLink to="/contact">Ask us</TextLink> what is possible. A completion certificate, if your enrollment includes one, does not depend on the exam.</>],
        ]} />
      </Section>
      <Section id="not-shown" title="What others do not see" phrase="do not see" tone="sheet">
        <p>The certificate and the public check show that the exam was passed as part of an expert certificate. They leave out the rest.</p>
        <Checklist not items={['Your score or the pass mark', 'How many attempts you needed', 'The questions or your answers']} />
        <Note>If an employer asks for your score, you can look it up under “Results” in your account and decide yourself whether to share it.</Note>
      </Section>
      <Section id="questions" title="Common questions"><QuestionList items={[
        ['Is the exam supervised?', 'The platform has a time limit, a limited number of attempts and questions picked at random. It does not watch you by camera. If an organization holds the exam in a supervised room, that is arranged outside this website.'],
        ['Do I get a completion certificate as well?', 'If your enrollment includes both types, yes. They are separate certificates with separate IDs.'],
        ['Does passing the exam alone give me the certificate?', 'No. The course has to be completed as well, including a minimum attendance if the course sets one.'],
      ]} /></Section>
    </InfoPage>
  );
}
