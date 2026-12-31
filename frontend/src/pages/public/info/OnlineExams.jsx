import { Check, Clock, ListChecks, Repeat, Target } from 'lucide-react';
import { Compare, Facts, Figure, InfoPage, Note, Section, Split, Steps } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import { Button, TextLink } from '@/components/ui';

const Sheet = () => (
  <div aria-hidden className="rounded-xl border border-line bg-surface">
    <div className="flex items-center justify-between gap-3 border-b border-line p-4"><div><b className="font-semibold">Final exam</b><p className="text-sm text-muted">1 of 20 answered</p></div><span className="flex items-center gap-2 text-xl font-semibold tabular-nums"><Clock className="size-5 text-muted" />28:40</span></div>
    <div className="p-4"><p className="font-semibold">1. Which certificate depends on an exam? <span className="text-sm font-normal text-muted">(2 marks)</span></p>
      <ul className="mt-3 space-y-2">{['Attendance', 'Completion', 'Expert'].map((name, i) => <li key={name} className={`flex min-h-11 items-center gap-3 rounded-md border px-3 ${i === 2 ? 'border-primary bg-primary-soft' : 'border-line'}`}><span className="grid size-5 shrink-0 place-items-center rounded-full border border-field">{i === 2 && <Check className="size-3.5" />}</span>{name}</li>)}</ul></div>
  </div>
);

export default function OnlineExams() {
  return (
    <InfoPage path="/online-exams" phrase="online exams" actions={<Button to="/login">Sign in to your exams</Button>} related={['/certificates/expert', '/learning', '/help/learners']}>
      <Section id="before" title="What you know before you start" phrase="before you start">
        <p>Each exam of your courses has a card in your account with its rules. They differ from exam to exam, so read them first.</p>
        <Facts boxed items={[
          { icon: ListChecks, title: 'Questions', text: 'How many there are. Every question has one correct answer among two to six options.' },
          { icon: Clock, title: 'Time', text: 'How many minutes you have, and the dates on which the exam opens and closes, if there are any.' },
          { icon: Target, title: 'Pass mark', text: 'The percentage you need to reach.' },
          { icon: Repeat, title: 'Attempts', text: 'How many you may take and how many you have used.' },
        ]} />
      </Section>
      <Section id="during" title="During the exam" phrase="the exam" tone="sheet">
        <Split figure={<Figure caption="The time left stays visible at the top while you scroll."><Sheet /></Figure>}>
          <p>The questions are picked from the exam’s question collection and put in a random order, so two attempts are usually not the same.</p>
          <p>You can answer in any order and change an answer as often as you like until you finish. Each choice is saved as you make it.</p>
          <p>If a choice could not be saved, for example because the connection dropped, a notice at the top says so and offers “Save again”.</p>
        </Split>
      </Section>
      <Section id="clock" title="The clock keeps running" phrase="keeps running">
        <p>The time is measured by our server from the moment you start. Reloading or closing the page does not stop it.</p>
        <Steps row items={[
          { title: 'You close the page', text: 'Your saved answers stay. Open the exam again and choose “Continue exam”.' },
          { title: 'You change device', text: 'Sign in there and continue the same attempt with the time that is left.' },
          { title: 'Time runs out', text: 'The answers saved so far are sent automatically and marked.' },
        ]} />
        <Note tone="warn" title="Starting uses an attempt">The attempt counts from the moment you choose “Start exam”, even if you leave without answering. Start when you have enough time and a stable connection.</Note>
      </Section>
      <Section id="result" title="How the result is worked out" phrase="worked out">
        <p>The result appears as soon as you finish, and you also get it by email. A question can be worth more than one mark. The score is the share of all marks you earned. A wrong or missing answer earns nothing, and no marks are taken away for it.</p>
        <Compare caption="A worked example with a pass mark of 60 percent" columns={['Example, pass mark 60%', 'Marks', 'Score', 'Result']} rows={[
          ['First attempt', '14 of 25', '56%', 'Not passed'],
          ['Second attempt', '15 of 25', '60%', 'Passed: reaching the pass mark is enough'],
        ]} />
        <p>You see the marks, the percentage, the pass mark and whether you passed. Which questions were right or wrong is not shown. Every attempt stays in your list of results.</p>
      </Section>
      <Section id="blocked" title="Why an exam may not open" phrase="may not open">
        <Compare caption="Notices on an exam card" columns={['Notice', 'Meaning', 'What to do']} rows={[
          ['Not open yet', 'The opening date is in the future', 'Come back at the time shown on the card'],
          ['Closed', 'The closing date has passed', <>Ask <TextLink to="/contact">our team</TextLink> whether it opens again</>],
          ['Complete the course first', 'This exam opens after the course', 'Finish what your course page still lists'],
          ['No attempts left', 'You have used all attempts', <><TextLink to="/contact">Write to us</TextLink>. Only the organization can change the limit</>],
        ]} />
      </Section>
      <Section id="questions" title="Common questions"><QuestionList items={[
        ['I passed. Do I get a certificate now?', <>If it is the exam set for this certificate, it is one of two conditions of the <TextLink to="/certificates/expert">expert certificate</TextLink>. The course must be completed as well. Your course page shows whether anything is still missing.</>],
        ['I passed, but tried again and failed. What counts?', 'The pass. One passed attempt is enough, and a later attempt does not take it away. The card also shows your best score.'],
        ['Can I take an exam on a phone?', 'Yes, it runs in the browser. For a long exam a larger screen and a fixed connection are more comfortable.'],
      ]} /></Section>
    </InfoPage>
  );
}
