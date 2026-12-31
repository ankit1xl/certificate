import { BookOpenText, Check, ExternalLink, Lock, Play } from 'lucide-react';
import { Checklist, Compare, Facts, Figure, InfoPage, Note, Section, Split } from '@/components/site/info';
import { QuestionList } from '@/components/site/Questions';
import { Button, TextLink } from '@/components/ui';

const LESSONS = [['Introduction', 'Done', Check], ['A short film', 'Video and quiz', Play], ['Summary', 'Locked. Finish lesson 2 first.', Lock]];
const List = () => (
  <ol aria-hidden className="divide-y divide-line rounded-xl border border-line bg-surface">{LESSONS.map(([name, state, Icon], i) => (
    <li key={name} className="flex items-start gap-3 p-4"><Icon className={`mt-0.5 size-5 shrink-0 ${i ? 'text-muted' : 'text-good'}`} /><span><b className="font-semibold">{i + 1}. {name}</b><span className="block text-sm text-muted">{state}</span></span></li>
  ))}</ol>
);
// Played parts of a ten-minute film, in minutes.
const PLAYED = [[0, 4], [6, 8]];
const Film = () => (
  <div aria-hidden className="rounded-xl border border-line bg-surface p-4">
    <div className="relative h-7 overflow-hidden rounded-md bg-sunken">{PLAYED.map(([from, to]) => <span key={from} className="absolute inset-y-0 bg-primary" style={{ left: `${from * 10}%`, width: `${(to - from) * 10}%` }} />)}</div>
    <div className="mt-1.5 flex justify-between text-sm text-muted tabular-nums"><span>0:00</span><span>4:00</span><span>8:00</span><span>10:00</span></div>
    <p className="mt-3 text-sm"><b className="font-semibold">Watched 60%</b> of the 90% needed</p>
  </div>
);

export default function Learning() {
  return (
    <InfoPage path="/learning" phrase="on this site" actions={<Button to="/courses">Browse courses</Button>} related={['/online-exams', '/certificates/completion', '/how-it-works']}>
      <Section id="page" title="One page for the whole course" phrase="whole course">
        <Split figure={<Figure caption="A lesson list. The second lesson is open to you, the third waits for it."><List /></Figure>}>
          <p>All lessons of a course are in one list. Open a lesson and it unfolds on the same page. The next one you have not finished is opened for you when you come back.</p>
          <p>Beside the list you see your progress, the sessions you attended if the course has any, and for each certificate what is still missing.</p>
        </Split>
        <div className="q-three">
          <Facts boxed items={[
            { icon: BookOpenText, title: 'Text', text: 'You read it directly on the page.' },
            { icon: Play, title: 'Video', text: 'Films from YouTube and Vimeo play inside the lesson.' },
            { icon: ExternalLink, title: 'Link', text: 'A button opens material on another website, for example a document.' },
          ]} />
        </div>
      </Section>
      <Section id="finished" title="When a lesson counts as finished" phrase="counts as finished">
        <p>Each course decides how much has to be proven. In a simple course you tick off the lessons yourself. Others ask for more, and the lesson then says so.</p>
        <Compare caption="What finishes a lesson" columns={['If the lesson has', 'You have to', 'It is finished']} rows={[
          ['No conditions', 'Read, watch or open it', 'When you mark it as done'],
          ['A tracked video', 'Play at least 90% of the video', 'By itself'],
          ['A quiz', 'Answer every question correctly', 'By itself, once any tracked video is watched too'],
          ['A reading time', 'Keep the lesson for the time shown', 'When you mark it as done after that time'],
        ]} />
        <p>The reading time follows the length of the text: about one minute for 200 words, at least 15 seconds and at most 10 minutes. It starts when you first open the lesson. A text with a quiz has no reading time.</p>
      </Section>
      <Section id="video" title="How watching is counted" phrase="is counted" tone="tint">
        <Split flip figure={<Figure caption="Minutes 0 to 4 and 6 to 8 of a ten-minute film were played. That is six of ten minutes."><Film /></Figure>}>
          <p>In a course that tracks videos, only the parts you really play count. Skipping forward leaves a gap, and watching the same part twice counts once.</p>
          <p>You may play faster, up to double speed. Your progress is saved while you watch, so you can stop and go on later from the first part you have not seen.</p>
        </Split>
        <Note>Only links to a single YouTube or Vimeo video can be tracked. Other videos open through a button.</Note>
      </Section>
      <Section id="quiz" title="Quizzes inside lessons" phrase="inside lessons">
        <Checklist items={[
          'A quiz has one to five questions, each with one correct answer.',
          'All answers must be correct. If some are not, you see how many were right, but not which ones.',
          'After a wrong try you wait one minute. There is no limit on the number of tries.',
          <>A quiz only finishes its lesson. The <TextLink to="/online-exams">exam for an expert certificate</TextLink> is separate and has its own rules.</>,
        ]} />
      </Section>
      <Section id="order" title="Lessons in order" phrase="in order">
        <p>Some courses open the lessons one after the other. You then see the titles of the later lessons, but their content stays locked until the lesson before is finished. In all other courses you choose the order yourself.</p>
        <p>Lessons you have finished stay open, so you can return to them for as long as you are enrolled.</p>
      </Section>
      <Section id="questions" title="If something does not count"><QuestionList items={[
        ['The video is over, but the lesson is not finished.', 'Look at the percentage under the video. If it is below 90%, a part was skipped. Play the video from the start or go to the part you missed. If the lesson also has a quiz, that must be passed too.'],
        ['The video does not play.', <>Your connection may block YouTube or Vimeo, or the video may have been removed. Try another connection. If that does not help, <TextLink to="/contact">tell us</TextLink> the course and the lesson.</>],
        ['The connection was lost while I was watching.', 'Keep the page open. It says that the progress could not be saved and tries again until the connection is back.'],
        ['Can I mark a lesson as not done?', 'Yes, in lessons that you tick off yourself and that may be taken in any order. A lesson that was finished by a video, a quiz or a reading time stays finished.'],
      ]} /></Section>
    </InfoPage>
  );
}
