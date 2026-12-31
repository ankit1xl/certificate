import { ArrowRight, Check, ChevronRight, CircleCheck, Info, Minus, TriangleAlert, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSite } from '@/context/SiteContext';
import { useTitle } from '@/lib/hooks';
import { infoPage } from '@/pages/public/info/pages';
import { Accented, IconTile, Scene } from '.';
import PageBanner from './PageBanner';

/**
 * The frame of every information page. path: its entry in pages.js, which gives heading, summary and tab title.
 * phrase: a part of the heading in the accent. text: another line under the heading than the summary.
 * actions: buttons in the banner. related: up to four paths shown at the end.
 * With four or more sections a list of them appears beside the text on wide screens.
 */
export function InfoPage({ path, title, text, phrase, actions, related = [], children }) {
  const entry = infoPage(path);
  const { site } = useSite();
  const { hash } = useLocation();
  const body = useRef(null);
  const [sections, setSections] = useState([]);
  useTitle(site.organizationName ? `${entry.title} | ${site.organizationName}` : entry.title, entry.description);
  useLayoutEffect(() => {
    setSections([...body.current.querySelectorAll('section[id] > h2')].map((h) => [h.parentElement.id, h.textContent]));
  }, [path]);
  useLayoutEffect(() => { if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView(); }, [hash]);
  return (
    <>
      <PageBanner eyebrow={entry.name} title={title ?? entry.title} phrase={phrase} text={text ?? entry.description}>{actions}</PageBanner>
      <div className="site-width info" data-list={sections.length > 3 || undefined}>
        {sections.length > 3 && <nav aria-label="On this page" className="info-list"><p>On this page</p><ul>{sections.map(([id, name]) => <li key={id}><a href={`#${id}`}>{name}</a></li>)}</ul></nav>}
        <div ref={body} className="info-body">{children}</div>
      </div>
      {related.length > 0 && <aside aria-labelledby="related" className="info-related"><div className="site-width"><h2 id="related" className="site-display">Read next</h2><Cards items={related} /></div></aside>}
    </>
  );
}

/** tone: 'plain', 'sheet' (white paper), 'tint' (pale teal) or 'deep' (dark teal, for text, Steps and Checklist only). */
export function Section({ id, title, phrase, tone = 'plain', children }) {
  return <section id={id} className={`info-section info-${tone}`}><h2 className="site-display"><Accented text={title} phrase={phrase} /></h2>{children}</section>;
}
/** Numbered steps. items: [{ title, text }]. row: beside each other on wide screens, for three or four short steps. */
export const Steps = ({ items, row }) => <ol className="info-steps" data-row={row || undefined}>{items.map(({ title, text }) => <li key={title}><h3>{title}</h3><div>{text}</div></li>)}</ol>;
/** Short facts with an icon. items: [{ icon, title, text }]. boxed: on paper tiles. */
export const Facts = ({ items, boxed }) => <ul className="info-facts" data-boxed={boxed || undefined}>{items.map(({ icon, title, text }) => <li key={title}><IconTile icon={icon} /><div><h3>{title}</h3><div>{text}</div></div></li>)}</ul>;

const cell = (value) => (value === true ? <><Check aria-hidden /><span className="sr-only">Yes</span></> : value === false ? <><Minus aria-hidden /><span className="sr-only">No</span></> : value);
/**
 * A comparison table that turns into one block per row on narrow screens. caption: says what is compared, read by screen readers.
 * columns: names, the first above the row names. rows: arrays with one value per column; true and false become a tick and a dash.
 */
export function Compare({ caption, columns, rows }) {
  // The roles are written out because the narrow layout changes `display`, which would otherwise take them away.
  return (
    <table role="table" className="info-compare">
      <caption className="sr-only">{caption}</caption>
      <thead role="rowgroup"><tr role="row">{columns.map((c) => <th key={c} role="columnheader" scope="col">{c}</th>)}</tr></thead>
      <tbody role="rowgroup">{rows.map(([name, ...values]) => <tr key={name} role="row"><th role="rowheader" scope="row">{name}</th>{values.map((v, i) => <td key={columns[i + 1]} role="cell"><span aria-hidden className="info-compare-name">{columns[i + 1]}</span><span className="info-compare-value">{cell(v)}</span></td>)}</tr>)}</tbody>
    </table>
  );
}
/** items: texts or elements. not: a list of what does not happen or is not included. */
export const Checklist = ({ items, not }) => <ul className="info-checks" data-not={not || undefined}>{items.map((item, i) => <li key={typeof item === 'string' ? item : i}>{not ? <X aria-hidden /> : <Check aria-hidden />}<div>{item}</div></li>)}</ul>;

const NOTE = { info: Info, good: CircleCheck, warn: TriangleAlert };
/** tone: info, good or warn. */
export function Note({ tone = 'info', title, children }) {
  const Icon = NOTE[tone];
  return <div className={`info-note info-note-${tone}`}><Icon aria-hidden /><div>{title && <p className="font-semibold">{title}</p>}<div>{children}</div></div></div>;
}
/** Text with a picture (one of the names in pictures.js) or any `figure` beside it. flip: the picture comes first on wide screens. */
export const Split = ({ picture, figure, flip, children }) => <div className="info-split" data-flip={flip || undefined}><div className="info-prose">{children}</div><div className="info-split-side">{picture ? <div className="info-picture"><Scene name={picture} /></div> : figure}</div></div>;
/** A frame for a small drawing or example. label: usually "Sample". caption: the visible explanation under it. */
export const Figure = ({ label = 'Sample', caption, children }) => <figure className="info-figure"><div className="info-figure-box">{label && <span className="site-sample">{label}</span>}{children}</div>{caption && <figcaption>{caption}</figcaption>}</figure>;
/** Paragraphs and lists at a comfortable line length. */
export const Prose = ({ children }) => <div className="info-prose">{children}</div>;

/** Links to other pages. items: a path from pages.js, or { to, icon, title, text }. */
export function Cards({ items }) {
  const list = items.map((i) => { if (typeof i !== 'string') return i; const p = infoPage(i); return { to: p.path, icon: p.icon, title: p.name, text: p.menu }; });
  return <ul className="info-cards">{list.map(({ to, icon, title, text }) => <li key={to}><IconTile icon={icon} /><h3 className="font-serif"><Link to={to}>{title}</Link></h3><p>{text}</p><ArrowRight aria-hidden /></li>)}</ul>;
}
/** Rows of links with a one-line note, for longer lists. items: as in Cards, without icons. */
export function LinkRows({ items }) {
  const list = items.map((i) => { if (typeof i !== 'string') return i; const p = infoPage(i); return { to: p.path, title: p.name, text: p.menu }; });
  return <ul className="info-rows">{list.map(({ to, title, text }) => <li key={to}><Link to={to}><span><b>{title}</b>{text}</span><ChevronRight aria-hidden /></Link></li>)}</ul>;
}
