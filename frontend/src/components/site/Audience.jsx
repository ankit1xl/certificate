import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Scene, SectionHead } from '.';

const PANELS = [
  ['learn', 'For learners', 'Study online, meet the requirements and keep every certificate in one account.', '/courses', 'Browse courses'],
  ['group', 'For colleges and companies', 'Upload your students from a spreadsheet and pay once for the batch.', '/partners/register', 'Register as a partner'],
  ['verify', 'For employers', 'Enter an ID or scan the code. It is free and needs no account.', '/verify', 'Check a certificate'],
];
export default function Audience() {
  return (
    <section className="site-section site-width">
      <SectionHead eyebrow="Who it is for" title="For those who earn, arrange and check certificates" phrase="earn, arrange and check" />
      <ul className="site-panels">{PANELS.map(([picture, title, text, to, label]) => <li key={picture}><div><h3 className="font-serif">{title}</h3><p>{text}</p><Link to={to}>{label}<ArrowRight aria-hidden /></Link></div><Scene name={picture} /></li>)}</ul>
    </section>
  );
}
