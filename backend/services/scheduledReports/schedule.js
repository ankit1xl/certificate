/* featureos:scheduled-reports-module@1.0.8 */
// Calendar work is done on plain { y, m, d } days, and turned into an instant only at the end, so clock changes cannot shift a day.
export const PROJECT_TZ = 'Asia/Kolkata';
const DAY = 86_400_000;
const formatters = new Map();
function parts(date, tz) {
  if (!formatters.has(tz)) formatters.set(tz, new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const p = Object.fromEntries(formatters.get(tz).formatToParts(date).map((x) => [x.type, Number(x.value)]));
  return { y: p.year, m: p.month, d: p.day, h: p.hour, min: p.minute, s: p.second };
}
/** The zone's clock reading as a UTC date. Excel cells and calendar arithmetic use it. */
export const wallClock = (date, tz) => { const p = parts(date, tz); return new Date(Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s)); };
/** The instant when a zone's clock shows this day and time. In a spring gap it lands just after the gap. */
export function instant({ y, m, d }, time, tz) {
  const [h, min] = time.split(':').map(Number);
  const wanted = Date.UTC(y, m - 1, d, h, min);
  const offset = (t) => wallClock(new Date(t), tz).getTime() - Math.floor(t / 1000) * 1000;
  const first = wanted - offset(wanted);
  const second = wanted - offset(first);
  if (wallClock(new Date(second), tz).getTime() === wanted) return new Date(second);
  return new Date(Math.max(first, second));
}
const dayOf = (date, tz) => { const { y, m, d } = parts(date, tz); return { y, m, d }; };
const shift = ({ y, m, d }, n) => { const t = new Date(Date.UTC(y, m - 1, d + n)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
const weekday = ({ y, m, d }) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const isoDay = ({ y, m, d }) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export const parseDay = (s) => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };

function sendsOn(s, day) {
  if (s.every !== 'monthly') return s.days.includes(weekday(day));
  const end = lastDay(day.y, day.m);
  return day.d === (s.dayOfMonth === 'last' ? end : Math.min(s.dayOfMonth, end));
}
/** Send times after a moment, soonest first. */
export function nextRuns(s, after = new Date(), count = 3) {
  const out = [];
  let day = shift(dayOf(after, s.timezone), -1);
  for (let i = 0; i < 400 && out.length < count; i += 1, day = shift(day, 1)) {
    if (!sendsOn(s, day)) continue;
    const at = instant(day, s.time, s.timezone);
    if (at > after) out.push(at);
  }
  return out;
}
/** The latest send time at or before a moment. After downtime this is the one that still goes out. */
export function lastSlot(s, before = new Date()) {
  let day = shift(dayOf(before, s.timezone), 1);
  for (let i = 0; i < 400; i += 1, day = shift(day, -1)) {
    if (!sendsOn(s, day)) continue;
    const at = instant(day, s.time, s.timezone);
    if (at <= before) return at;
  }
  return null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mon = (m) => MONTHS[m - 1].slice(0, 3);
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dayLabel = ({ y, m, d }) => `${d} ${mon(m)} ${y}`;
export function rangeLabel(a, b) {
  if (isoDay(a) === isoDay(b)) return dayLabel(a);
  if (a.y !== b.y) return `${dayLabel(a)} – ${dayLabel(b)}`;
  return a.m === b.m ? `${a.d}–${b.d} ${mon(b.m)} ${b.y}` : `${a.d} ${mon(a.m)} – ${b.d} ${mon(b.m)} ${b.y}`;
}
const span = (first, last, tz) => ({ first, last, from: instant(first, '00:00', tz), to: instant(shift(last, 1), '00:00', tz) });
/** A closed range that ended before the send day: yesterday, the seven days before, or the month before. `to` is exclusive. */
export function periodFor(s, at) {
  const today = dayOf(at, s.timezone);
  const tz = s.timezone;
  let p;
  if (s.every === 'daily') { const y = shift(today, -1); p = { ...span(y, y, tz), subjectDate: dayLabel(today), label: `${DOW[weekday(y)]} ${dayLabel(y)}` }; }
  else if (s.every === 'weekly') p = span(shift(today, -7), shift(today, -1), tz);
  else {
    const first = today.m === 1 ? { y: today.y - 1, m: 12, d: 1 } : { y: today.y, m: today.m - 1, d: 1 };
    p = { ...span(first, { ...first, d: lastDay(first.y, first.m) }, tz), label: `${MONTHS[first.m - 1]} ${first.y}` };
  }
  p.label ??= rangeLabel(p.first, p.last);
  p.subjectDate ??= p.label;
  const before = s.every === 'monthly' ? { y: p.first.m === 1 ? p.first.y - 1 : p.first.y, m: p.first.m === 1 ? 12 : p.first.m - 1, d: 1 } : shift(p.first, s.every === 'daily' ? -1 : -7);
  p.previous = span(before, shift(p.first, -1), tz);
  p.versus = { daily: 'the day before', weekly: 'the seven days before', monthly: 'the month before' }[s.every];
  p.key = `${s.every}:${isoDay(p.first)}:${isoDay(p.last)}`;
  return p;
}
export const customPeriod = (from, to, tz) => { const [a, b] = [parseDay(from), parseDay(to)]; return { ...span(a, b, tz), label: rangeLabel(a, b) }; };
export function lastDays(n, end, tz) { const last = shift(dayOf(end, tz), -1); const first = shift(last, 1 - n); return { ...span(first, last, tz), label: rangeLabel(first, last) }; }

export function timeLabel(date, tz) { const p = parts(date, tz); return `${p.h % 12 || 12}:${String(p.min).padStart(2, '0')} ${p.h < 12 ? 'AM' : 'PM'}`; }
export const dateLabel = (date, tz) => dayLabel(dayOf(date, tz));
export const longDate = (date, tz) => { const d = dayOf(date, tz); return `${DOW[weekday(d)]} ${dayLabel(d)}`; };
export const stamp = (date, tz) => `${dateLabel(date, tz)}, ${timeLabel(date, tz)}`;
const ZONES = { 'Asia/Kolkata': 'India time', 'Europe/London': 'UK time' };
export const zoneName = (tz) => ZONES[tz] ?? (tz === 'UTC' ? 'UTC' : `${tz.split('/').pop().replace(/_/g, ' ')} time`);

export const CADENCE = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };
const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function scheduleSentence(s) {
  const [h, m] = s.time.split(':').map(Number);
  const at = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}, ${zoneName(s.timezone)}`;
  if (s.every === 'monthly') return `Every month on the ${s.dayOfMonth === 'last' ? 'last day' : ordinal(s.dayOfMonth)} at ${at}`;
  if (s.days.length === 7) return `Every day at ${at}`;
  const names = [1, 2, 3, 4, 5, 6, 0].filter((d) => s.days.includes(d)).map((d) => FULL[d]);
  return `Every ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} at ${at}`;
}
export const shortMonthNote = (s) => (s.every === 'monthly' && s.dayOfMonth > 28 ? `Months without a ${ordinal(s.dayOfMonth)} send on their last day instead.` : null);

/** Daily, Weekly and Monthly in a name or subject follow the schedule and keep their case. */
export const followCadence = (text, every) => (text ?? '').replace(/\b(daily|weekly|monthly)\b/gi, (w) => {
  const next = CADENCE[every];
  if (w === w.toUpperCase()) return next.toUpperCase();
  return w[0] === w[0].toUpperCase() ? next : next.toLowerCase();
});
/** The one place that writes a subject. A single partner's name leads it, never twice. */
export function buildSubject({ subject, name, only, period, madeAt, timezone, test }) {
  let base = (subject || name || 'Report').replace(/\s+/g, ' ').trim();
  if (only && ![base, name].some((t) => (t ?? '').toLowerCase().includes(only.toLowerCase()))) base = `${only} · ${base}`;
  const added = ` – ${period.subjectDate} – ${timeLabel(madeAt, timezone)}`;
  return { base, added, subject: `${test ? '[Test] ' : ''}${base}${added}` };
}
export function fileName({ name, only, period }, ext) {
  const slug = (s) => s.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  const lead = only && !name.toLowerCase().includes(only.toLowerCase()) ? `${slug(only)}-` : '';
  return `${lead}${slug(name) || 'report'}-${slug(period.label)}.${ext}`.replace(/^-/, '');
}
export { DAY };
