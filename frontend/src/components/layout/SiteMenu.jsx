import { ArrowRight, ChevronDown, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { IconTile, Scene } from '@/components/site';
import VerifyBar from '@/components/site/VerifyBar';
import { IconButton, Skeleton } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { useApi, useDialog } from '@/lib/hooks';
import { MENU, sectionOf } from './siteLinks';

const OPEN_AFTER = 120; const CLOSE_AFTER = 260; // ms: long enough to cross other names on the way to the panel

const Item = ({ link: { path, name, menu, icon } }) => <li><NavLink end to={path} className="menu-link"><IconTile icon={icon} /><span><b>{name}</b>{menu}</span></NavLink></li>;
const Column = ({ title, children }) => <div><p className="menu-title">{title}</p><ul>{children}</ul></div>;

function OpenCourses({ query: { data, error } }) {
  return (
    <Column title="Open courses">
      {!data && !error && [1, 2, 3].map((n) => <li key={n}><Skeleton className="my-1 h-11" /></li>)}
      {data?.slice(0, 5).map((c) => <li key={c._id}><NavLink to={`/courses/${c.slug}`} className="menu-course">{c.title}</NavLink></li>)}
      {(error || data?.length === 0) && <li className="menu-none">{error ? 'The courses could not be loaded.' : 'No courses are open right now.'}{!error && <Link to="/contact">Tell us what you want to learn</Link>}</li>}
      <li><NavLink end to="/courses" className="menu-all">All courses<ArrowRight aria-hidden /></NavLink></li>
    </Column>
  );
}
const Feature = ({ picture, text, to, label }) => <div className="menu-feature"><Scene name={picture} /><div><p>{text}</p><Link to={to}>{label}<ArrowRight aria-hidden /></Link></div></div>;
function FeatureOf({ section }) {
  const { site } = useSite();
  if (section === 'certificates') return <div className="menu-feature menu-verify"><Scene name="verify" /><div><p>Check a certificate now</p><VerifyBar action="Check" /></div></div>;
  return {
    courses: site.allowStudentRegistration ? <Feature picture="learn" text="An account keeps your courses, exams and certificates together." to="/register" label="Create account" /> : <Feature picture="learn" text="Our team or your institution enrolls you in a course." to="/how-it-works" label="See how it works" />,
    solutions: <Feature picture="group" text="Not sure which way fits your group? Tell us what you plan." to="/contact" label="Write to us" />,
    partners: <Feature picture="closing" text="Enroll a whole group from one spreadsheet." to="/partners/register" label="Register as a partner" />,
    help: <Feature picture="banner" text="No answer to your question?" to="/contact" label="Ask our team" />,
  }[section];
}

/** The wide menu. A panel opens with a click, or when the mouse rests on its name. A click on a panel that the mouse opened keeps it open. */
export function MegaMenu() {
  const { pathname, key: visit } = useLocation();
  const nav = useRef(null);
  const timer = useRef(0);
  // at: the visit it was opened in, so that every navigation closes it. held: opened with a click.
  const [state, setState] = useState(null);
  const open = state?.at === visit ? state.key : null;
  const [asked, setAsked] = useState(false);
  const courses = useApi(asked ? '/courses' : null);
  const show = (key, held) => { clearTimeout(timer.current); if (key === 'courses') setAsked(true); setState((s) => ({ key, held, at: visit, moved: s?.at === visit })); };
  const close = useCallback(() => { clearTimeout(timer.current); setState(null); }, []);
  const later = (fn, ms) => { clearTimeout(timer.current); timer.current = setTimeout(fn, ms); };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!nav.current.contains(e.target)) close(); };
    const escape = (e) => {
      if (e.key !== 'Escape') return;
      if (nav.current.contains(document.activeElement)) nav.current.querySelector('[aria-expanded="true"]')?.focus();
      close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open, close]);
  const mouse = (fn) => (e) => { if (e.pointerType === 'mouse') fn(); };
  const current = sectionOf(pathname);
  return (
    <nav ref={nav} aria-label="Main" className="menu" onBlur={(e) => { if (e.relatedTarget && !nav.current.contains(e.relatedTarget)) close(); }}
      onPointerLeave={mouse(() => { if (open && !state.held) later(close, CLOSE_AFTER); else clearTimeout(timer.current); })}>
      <ul>
        {MENU.map(({ key, name, columns }) => {
          const on = open === key;
          return (
            <li key={key}>
              <button type="button" aria-expanded={on} aria-controls={on ? `menu-${key}` : undefined} data-current={current === key || undefined} className="site-nav-link menu-button"
                onPointerEnter={mouse(() => { if (key === 'courses') setAsked(true); if (!on) later(() => show(key, state?.held && Boolean(open)), OPEN_AFTER); })} onClick={() => (on && state.held ? close() : show(key, true))}>
                {name}<ChevronDown aria-hidden />
              </button>
              {on && (
                <div id={`menu-${key}`} className="menu-panel" data-moved={state.moved || undefined} onPointerEnter={mouse(() => clearTimeout(timer.current))}>
                  <div className="site-width" data-columns={columns.length + (key === 'courses')}>
                    {columns.map(([title, links]) => <Column key={title} title={title}>{links.map((l) => <Item key={l.path} link={l} />)}</Column>)}
                    {key === 'courses' && <OpenCourses query={courses} />}
                    <FeatureOf section={key} />
                  </div>
                </div>
              )}
            </li>
          );
        })}
        <li><NavLink to="/verify" className="site-nav-link" onPointerEnter={mouse(() => { if (open && !state.held) later(close, CLOSE_AFTER); else clearTimeout(timer.current); })}>Verify</NavLink></li>
      </ul>
    </nav>
  );
}

/** The menu on narrow screens: a drawer over the full height with one group open at a time. children: the account buttons. */
export function Drawer({ onClose, children }) {
  const ref = useRef(null);
  const { pathname } = useLocation();
  const [open, setOpen] = useState(() => sectionOf(pathname) ?? null);
  useDialog(ref, onClose);
  useEffect(() => { // a dialog hidden by a wider window would still block the page
    const wide = window.matchMedia('(min-width: 1024px)');
    const change = () => { if (wide.matches) onClose(); };
    wide.addEventListener('change', change);
    return () => wide.removeEventListener('change', change);
  }, [onClose]);
  return (
    <dialog ref={ref} aria-label="Menu" className="drawer" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current || e.target.closest('a')) onClose(); }}>
      <div className="drawer-body">
        <header><p className="site-display">Menu</p><IconButton label="Close menu" icon={X} onClick={onClose} /></header>
        <nav aria-label="Main">
          <NavLink to="/verify" className="drawer-top">Verify a certificate</NavLink>
          {MENU.map(({ key, name, columns }) => (
            <div key={key} className="drawer-group">
              <button type="button" aria-expanded={open === key} aria-controls={`drawer-${key}`} onClick={() => setOpen(open === key ? null : key)}>{name}<ChevronDown aria-hidden /></button>
              <ul id={`drawer-${key}`} hidden={open !== key}>
                {key === 'courses' && <li><NavLink end to="/courses">All courses</NavLink></li>}
                {columns.flatMap(([, links]) => links).map((l) => <li key={l.path}><NavLink end to={l.path}>{l.name}</NavLink></li>)}
              </ul>
            </div>
          ))}
        </nav>
        <div className="drawer-account">{children}</div>
      </div>
    </dialog>
  );
}
