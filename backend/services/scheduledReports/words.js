/* featureos:scheduled-reports-module@1.0.8 */
import { dateLabel } from './schedule.js';

export const number = (n) => new Intl.NumberFormat('en-IN').format(n);
export const rupees = (paise) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(paise / 100);
export const plural = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
export const joined = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
export const ratio = (a, b) => (b ? a / b : null);
export const pct = (r) => (r === null || r === undefined ? '—' : `${Math.round(r * 100)}%`);
export const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');

/** Every calculation is written as: Name = words (number) operator words (number) = result. */
export const sumLine = (name, items, show = number) => `${name} = ${items.map(([words, n]) => `${words} (${show(n)})`).join(' + ')} = ${show(items.reduce((s, [, n]) => s + n, 0))}`;
export const lessLine = (name, [w1, a], [w2, b], show = number) => `${name} = ${w1} (${show(a)}) − ${w2} (${show(b)}) = ${show(a - b)}`;
export const rateLine = (name, [w1, a], [w2, b]) => `${name} = ${w1} (${number(a)}) ÷ ${w2} (${number(b)}) = ${b ? pct(a / b) : '— (nothing to divide yet)'}`;

/** No percentage when the earlier figure is missing or under 10: "217, up 1971%" tells nobody anything. */
export function change(now, before, versus) {
  if (before === null || before === undefined) return { delta: null, deltaNote: 'No change shown: there is no earlier period to compare with.' };
  if (now === before) return { delta: { dir: 'same', text: 'same', versus: `as ${versus}` }, deltaNote: `Compared with ${versus}.` };
  if (before < 10) return { delta: null, deltaNote: 'No change shown: the earlier figure was missing or under 10, so a % would mislead.' };
  const p = Math.round((Math.abs(now - before) / before) * 100);
  return { delta: { dir: now > before ? 'up' : 'down', text: `${now > before ? '↑' : '↓'} ${p < 1 ? 'under 1' : number(p)}%`, versus: `vs ${versus}` }, deltaNote: `Compared with ${versus}.` };
}
export function duration(ms) {
  if (ms === null || ms === undefined) return null;
  const min = Math.floor(ms / 60_000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return d < 14 && h % 24 ? `${plural(d, 'day')} ${h % 24} h` : plural(d, 'day');
}
/** Tells "nothing happened" from "nothing was ever recorded". */
export async function zeroReason(model, field, match, { things, period, tz }) {
  const last = await model.findOne({ $and: [match, { [field]: { $ne: null } }] }).sort({ [field]: -1 }).select(field).lean();
  if (!last) return `No ${things} have ever been recorded.`;
  return last[field] >= period.to
    ? `None fall in these dates. The latest is ${dateLabel(last[field], tz)}, after they ended.`
    : `None fall in these dates. The latest was on ${dateLabel(last[field], tz)}.`;
}

export const CRASHED = 'The server stopped while this was being sent. It was not sent again, in case it arrived.';
export const GONE = 'The report was deleted, or its sender is no longer active, before this could be sent.';
export const WAITING = 'Nobody on the list has confirmed their address yet, so nothing was sent.';
export const overLimit = (n) => `The limit of ${number(n)} report emails a day has been reached. It starts again tomorrow.`;
/** Older rows kept the server's own words in the reason. They are for staff, who find them beside each person. */
export const plainReason = (reason) => (!reason ? null : reason.startsWith('The report could not be made') ? 'The report could not be made.' : reason.replace(/ ?It said: ".*?"(?= The mail server|$)/gs, '').trim());
/** A mail server's answer as a plain sentence. Its own words are only ever shown to staff. */
export function mailProblem(said) {
  if (!said) return null;
  if (said === CRASHED) return said;
  if (/invalid login|\b53[045]\b|authenticat/i.test(said)) return 'The mail server did not accept the user name or password this product uses.';
  if (/ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|EHOST|timeout|greeting|getaddrinfo|socket|connection/i.test(said)) return 'The mail server could not be reached.';
  if (/\b552\b|too (big|large)|size limit/i.test(said)) return 'The mail server said the email is too big.';
  if (/recipient|refused|mailbox|\b55[013]\b/i.test(said)) return 'The mail server refused this address.';
  return 'The mail server did not accept this email.';
}
