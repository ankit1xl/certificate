/** Fine interlaced lines, as printed on real certificates. */
const wave = (phase) => Array.from({ length: 61 }, (_, i) => `${i ? 'L' : 'M'}${i * 10} ${(60 + 34 * Math.sin(i / 5 + phase) * Math.cos(i / 17)).toFixed(1)}`).join('');
export const Lines = () => <svg viewBox="0 0 600 120" preserveAspectRatio="none" className="site-lines">{Array.from({ length: 9 }, (_, i) => <path key={i} d={wave(i * 0.25)} />)}</svg>;

// Looks like a QR code but holds nothing, so nobody can scan a sample.
const DOTS = Array.from({ length: 169 }, (_, i) => [i % 13, Math.floor(i / 13)]).filter(([x, y]) => !(x < 4 && y < 4) && !(x > 8 && y < 4) && !(x < 4 && y > 8) && (x * x * 3 + y * 5 + x * y * 7) % 11 < 5);
export const FakeCode = () => <svg viewBox="0 0 13 13" className="site-code">{[[0, 0], [10, 0], [0, 10]].map(([x, y]) => <path key={`${x}-${y}`} d={`M${x} ${y}h3v3h-3Zm.6.6v1.8h1.8v-1.8Zm.5.5h.8v.8h-.8Z`} fillRule="evenodd" />)}{DOTS.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" />)}</svg>;

const EDGE = `${Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * 2 * Math.PI; const r = i % 2 ? 37 : 40; return `${i ? 'L' : 'M'}${(50 + r * Math.cos(a)).toFixed(1)} ${(42 + r * Math.sin(a)).toFixed(1)}`; }).join('')}Z`;
/** A gold paper seal with ribbon tails. */
export const Seal = () => (
  <svg viewBox="0 0 100 124" className="site-seal">
    <path className="site-gold-3" d="M32 70 22 120l15-9 10 12 6-48ZM68 70l10 50-15-9-10 12-6-48Z" />
    <path className="site-gold-2" d={EDGE} /><circle className="site-gold-1" cx="50" cy="42" r="31" /><circle className="site-gold-line" cx="50" cy="42" r="26" />
    <path className="site-gold-tick" d="m39 43 8 8 15-17" />
  </svg>
);
const LEAF = 'M0 0C9-7 12-18 7-30-3-23-7-11 0 0Z';
const LEAVES = [[42, 36, 0], [41, 58, -52], [41, 56, 48], [40, 80, -58], [40, 78, 54]];
export const Sprig = ({ className }) => <svg viewBox="0 0 80 110" className={`site-sprig ${className}`}><path className="site-gold-line" d="M40 108C38 80 40 50 42 34" /><g className="site-gold-1">{LEAVES.map(([x, y, turn]) => <path key={turn} d={LEAF} transform={`translate(${x} ${y}) rotate(${turn})`} />)}</g></svg>;

const PAPER = { attendance: ['Certificate of attendance', 'has attended the course'], completion: ['Certificate of completion', 'has completed the course'], expert: ['Expert certificate', 'has passed the exam of the course'] };
/** A sample certificate with invented contents. type: attendance, completion or expert. Hidden from screen readers, so describe it beside it. */
export function SamplePaper({ type = 'completion' }) {
  const [title, reason] = PAPER[type];
  return (
    <div aria-hidden className="site-paper">
      <div className="site-frame"><i /><i /><i /><i /></div>
      <Lines />
      <span className="site-sample">Sample</span>
      <p className="site-eyebrow">{title}</p>
      <p className="site-paper-small">This is to certify that</p>
      <p className="site-paper-name">Full name</p>
      <p className="site-paper-small">{reason}</p>
      <p className="site-paper-course">Course title</p>
      <div className="site-paper-foot"><div><FakeCode /><span>Certificate ID<b>CERT-SAMPLE</b></span></div><div className="site-paper-sign"><i />Authorised signature</div><Seal /></div>
    </div>
  );
}
