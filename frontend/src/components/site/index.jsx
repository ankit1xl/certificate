import { useId } from 'react';
import { useSite } from '@/context/SiteContext';
import { PICTURES } from './pictures';

/** A decorative scene. first: it is on screen at once, so it loads before the others. */
export function Scene({ name, first }) {
  const { display } = useSite();
  const { width, height, ...themes } = PICTURES[name];
  const [large, small] = themes[display.theme === 'dark' ? 'dark' : 'light'];
  return (
    <picture>
      <source media="(max-width: 699px)" srcSet={small} />
      <img src={large} alt="" width={width} height={height} loading={first ? 'eager' : 'lazy'} fetchPriority={first ? 'high' : 'auto'} decoding="async" className="site-scene" />
    </picture>
  );
}
/** Draws one phrase of a heading in the accent. */
export function Accented({ text, phrase }) {
  const at = phrase ? text.indexOf(phrase) : -1;
  if (at < 0) return text;
  return <>{text.slice(0, at)}<em className="site-em">{phrase}</em>{text.slice(at + phrase.length)}</>;
}
export function SectionHead({ eyebrow, title, phrase, text, className = 'max-w-2xl' }) {
  return (
    <div className={className}>
      <p className="site-eyebrow">{eyebrow}</p>
      <h2 className="site-display mt-4 text-[clamp(2rem,4vw,3.25rem)]"><Accented text={title} phrase={phrase} /></h2>
      {text && <p className="mt-4 text-lg text-pretty text-muted">{text}</p>}
    </div>
  );
}
export const Tile = ({ as: As = 'div', className = '', children }) => <As className={`site-tile ${className}`}>{children}</As>;
export const IconTile = ({ icon: Icon }) => <span aria-hidden className="site-icon"><Icon /></span>;

const WAVES = [
  'M0 96C180 20 330 18 520 74s360 78 560 18 270-62 360-34',
  'M0 58c150 62 330 84 540 30S900-2 1090 34s260 74 350 52',
  'M0 112c210-70 400-66 610-14s330 60 500 10 250-50 330-26',
];
/** One sheet of cut paper with a light edge. shape: 0 to 2; tone: 'back', 'middle', 'front', 'deep', 'sheet', or 'page' to flow into what follows. */
export function Wave({ shape = 0, tone = 'page', flip, className = '' }) {
  const id = useId();
  return (
    <svg aria-hidden viewBox="0 0 1440 260" preserveAspectRatio="none" className={`site-wave site-wave-${tone} ${className}`} style={flip ? { scale: '-1 1' } : undefined}>
      <linearGradient id={id} x1="0" y1="0" x2="0.15" y2="1"><stop offset="0" className="site-wave-from" /><stop offset="1" className="site-wave-to" /></linearGradient>
      <path d={`${WAVES[shape]}V260H0Z`} fill={`url(#${id})`} /><path d={WAVES[shape]} fill="none" className="site-wave-edge" />
    </svg>
  );
}
