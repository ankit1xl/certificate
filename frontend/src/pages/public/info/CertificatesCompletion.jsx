import { Check } from 'lucide-react';
import { Checklist, Compare, Figure, InfoPage, Note, Section, Split } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import { Button, TextLink } from '@/components/ui';

const Progress = () => (
  <div aria-hidden className="space-y-4 rounded-xl border border-line bg-surface p-4">
    <ol className="space-y-2">{['Lesson 1', 'Lesson 2', 'Lesson 3', 'Lesson 4', 'Lesson 5'].map((name, i) => <li key={name} className="flex items-center gap-3"><span className={`grid size-6 shrink-0 place-items-center rounded-full ${i < 4 ? 'bg-good-soft text-good' : 'border border-field'}`}>{i < 4 && <Check className="size-4" />}</span>{name}</li>)}</ol>
    <div><div className="mb-1.5 flex justify-between text-sm"><span>Lessons</span><b className="font-semibold">80%</b></div><div className="h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full w-4/5 rounded-full bg-primary" /></div></div>
  </div>
);

export default function CertificatesCompletion() {
  return (
    <InfoPage path="/certificates/completion" phrase="completion" actions={<Button to="/courses">Browse courses</Button>} related={['/learning', '/certificates/expert', '/certificates/corrections']}>
      <Section id="confirms" title="What it confirms" phrase="confirms">
        <Split figure={<Figure caption="Four of five lessons are finished. A course that asks for all lessons is not complete yet, one that asks for 80% is."><Progress /></Figure>}>
          <p>That a named person completed the course on the certificate. How much of a course has to be finished is set for each course and written on its page, for example “Complete 100% of the course material”.</p>
          <p>Every lesson counts the same, whether it is a short text or a long video. Your progress is the number of finished lessons out of all lessons, as a whole percentage.</p>
        </Split>
      </Section>
      <Section id="requirements" title="What a course can ask for" phrase="can ask for">
        <Compare caption="Requirements of a completion certificate" columns={['Requirement', 'Always?', 'Where you see it']} rows={[
          ['A share of the lessons finished', 'Yes, in courses with lessons, unless our team marks the course as completed for you', 'Course page and the progress bar in your account'],
          ['A minimum attendance', 'Only if the course sets one', 'Course page and the attendance bar in your account'],
          ['Videos watched, quizzes passed, reading time', 'Only if the course or lesson asks for it', 'In the lesson itself'],
          ['An exam', 'No, only for the expert certificate', false],
        ]} />
        <p>What it takes to finish a single lesson is explained on the page about <TextLink to="/learning">lessons</TextLink>.</p>
      </Section>
      <Section id="ready" title="Before you expect the certificate" phrase="expect the certificate" tone="deep">
        <Checklist items={['The status of the course in your account is “Completed”.', 'Nothing is listed under “Completion” in the certificates box of your course page.', 'The completion certificate is part of your enrollment. If it is missing from the box, it is not included.', 'Your name is spelled correctly in your profile, because that is how it will be printed.']} />
      </Section>
      <Section id="special" title="When our team marks a course as completed" phrase="as completed">
        <p>Our team can mark any course as completed for a learner, whatever the lesson progress says. This is needed when a course has no lessons on this site, for example because it takes place in a classroom: there is then nothing for you to tick off. A minimum attendance, if the course sets one, still applies.</p>
        <Note>A course that was completed stays completed. If a lesson is added later, you can still study it, but you do not lose the certificate.</Note>
      </Section>
      <Section id="questions" title="Common questions"><QuestionList items={[
        ['All lessons are done, but there is no certificate.', <>Look at the certificates box on your course page. It names what is missing, often a minimum attendance. If it says that the requirements are met, our team issues the certificate. If you are unsure, <TextLink to="/contact">write to us</TextLink>.</>],
        ['Is a completion certificate worth less than an expert certificate?', 'They answer different questions. Completion says that the course was finished, expert also says that an exam was passed. Which of them is accepted is decided by the person you show it to.'],
        ['Does the certificate show how long I studied?', 'No. It carries your name, the course, the date of issue, the issuer and the certificate ID.'],
      ]} /></Section>
    </InfoPage>
  );
}
