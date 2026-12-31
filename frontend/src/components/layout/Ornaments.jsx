// Engraved line work, as printed on certificates. Purely decorative; coloured in src/look/shell.css and hidden outside the staff look.

/** A closed wavy ring around the middle of a 400 by 400 drawing. */
function ring(radius, depth, petals, turn) {
  const points = Array.from({ length: 241 }, (_, i) => {
    const a = (i / 240) * 2 * Math.PI; const r = radius + depth * Math.sin(petals * a + turn);
    return `${(200 + r * Math.cos(a)).toFixed(1)} ${(200 + r * Math.sin(a)).toFixed(1)}`;
  });
  return `M${points.join('L')}Z`;
}
const weave = (radius, depth, petals, lines) => Array.from({ length: lines }, (_, i) => ring(radius, depth, petals, (i / lines) * 2 * Math.PI)).join('');
const OUTER = weave(158, 34, 12, 8);
const MIDDLE = weave(98, 24, 10, 6);
const INNER = weave(50, 14, 8, 5);

export const Rosette = ({ className = '' }) => (
  <svg className={`look-rosette ${className}`} viewBox="0 0 400 400" aria-hidden focusable="false">
    <path d={OUTER} /><path d={MIDDLE} className="look-rosette-gold" /><path d={INNER} />
  </svg>
);
