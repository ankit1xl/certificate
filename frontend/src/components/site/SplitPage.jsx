import { Award, Building2, ClipboardCheck, Download, QrCode } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import Brand from '@/components/layout/Brand';
import { useSite } from '@/context/SiteContext';
import { SIGN_IN } from './pictures';

const SIDES = {
  return: ['One account for courses, exams and certificates', [[ClipboardCheck, 'Continue your courses and exams'], [Download, 'Download and share your certificates'], [Building2, 'Partners manage their own students here']]],
  join: ['Learn, take the exam, receive your certificate', [[ClipboardCheck, 'Follow your progress in every course'], [Award, 'Earn attendance, completion or expert certificates'], [QrCode, 'Let anyone check them by ID or QR code']]],
};
/** Sign-in, registration and password pages: the form beside a picture in a paper arch. Below 1024px only the form. */
export default function SplitPage({ side, links, display }) {
  const { site, display: { theme } } = useSite();
  const [title, points] = SIDES[side];
  return (
    <div className="site-split">
      <div className="site-split-form">
        <header><Brand />{display}</header>
        <main id="main" tabIndex={-1} className="outline-none"><Outlet /></main>
        <footer><nav aria-label="Main">{[['/', 'Home'], ...links].map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}</nav><p>© {new Date().getFullYear()} {site.organizationName}</p></footer>
      </div>
      <aside aria-label="About your account" className="site-split-picture">
        <svg aria-hidden viewBox="0 0 100 900" preserveAspectRatio="none" className="site-split-edge">
          <path className="site-split-sheet" d="M-9-9H62V0C104 130 92 250 58 380S30 640 66 760 78 860 70 900V909H-9Z" /><path className="site-split-page" d="M-9-9H34V0C70 120 66 260 32 400S8 650 40 770 50 860 42 900V909H-9Z" />
        </svg>
        {/* Lazy, so that phones, where the picture is not shown, never load it. */}
        <div className="site-arch"><img src={SIGN_IN[theme === 'dark' ? 'dark' : 'light']} alt="" width="960" height="1200" loading="lazy" fetchPriority="high" decoding="async" /></div>
        <div className="site-split-note"><p className="site-display">{title}</p><ul>{points.map(([Icon, text]) => <li key={text}><Icon aria-hidden />{text}</li>)}</ul></div>
      </aside>
    </div>
  );
}
