import { Award, BookOpen, ClipboardCheck, ScanLine } from 'lucide-react';
import { TextLink } from '@/components/ui';
import { SectionHead } from '.';

const MOMENTS = [
  [BookOpen, 'Learn', 'Open the lessons online, read or watch them, and answer the short quiz where there is one. Your progress adds up as you go.'],
  [ClipboardCheck, 'Take the exam', 'It is timed and runs in the browser. Attendance and completion certificates do not need one.'],
  [Award, 'Receive the certificate', 'It is issued once every requirement is met, with its own ID and QR code.'],
  [ScanLine, 'Share it and get checked', 'Send the PDF or post it on LinkedIn. Whoever receives it can confirm it here.'],
];
const RIBBON = 'M160 0C160 60 70 40 70 110S250 250 250 330 70 470 70 550 250 690 250 770 160 830 160 880';

/** Four moments along one ribbon. Its accent line follows the scrolling. */
export default function Journey() {
  return (
    <section className="site-section site-width">
      <SectionHead className="mx-auto max-w-3xl text-center" eyebrow="How it works" title="From the course to a certificate that can be checked" phrase="can be checked" />
      <div className="site-journey">
        <div aria-hidden className="site-ribbon">
          <svg viewBox="0 0 320 880" preserveAspectRatio="none"><path d={RIBBON} /><path d={RIBBON} /></svg>
          <svg viewBox="0 0 320 880" preserveAspectRatio="none" className="site-ribbon-line"><path d={RIBBON} /></svg>
        </div>
        <ol>{MOMENTS.map(([Icon, title, text]) => <li key={title}><span aria-hidden><Icon /></span><div><h3 className="font-serif">{title}</h3><p>{text}</p></div></li>)}</ol>
      </div>
      <p className="mt-6 flex flex-wrap justify-center gap-x-8"><TextLink to="/how-it-works" className="inline-flex min-h-11 items-center">See every step</TextLink><TextLink to="/certificates" className="inline-flex min-h-11 items-center">Compare the certificates</TextLink></p>
    </section>
  );
}
