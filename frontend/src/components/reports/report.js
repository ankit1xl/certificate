/* featureos:scheduled-reports-module@1.0.8 */
import { number } from '@/lib/format';

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WEEK = [1, 2, 3, 4, 5, 6, 0];
export const STEPS = ['What\'s in it', 'Who gets it', 'When', 'Format & delivery'];
const CADENCE = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };
const EMAIL = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:".]{2,}$/;

export const emptyLogin = () => ({ dates: 'report', from: null, to: null, products: [], results: 'success', extras: [] });
export const emptyReport = (timezone) => ({
  name: '', about: { mode: 'all', partners: [], people: [] }, sections: [], loginHistory: null, recipients: [],
  schedule: { every: 'weekly', days: [1], dayOfMonth: 1, time: '09:00', timezone }, subject: '', note: '', formats: { pdf: true, xlsx: true }, skipWhenEmpty: false, rowLimits: {},
});
/** Only what the server accepts, so a loaded report can be compared, previewed and sent back. */
export const toPayload = (r, base = emptyReport()) => ({
  ...Object.fromEntries(Object.keys(base).map((k) => [k, r[k] ?? base[k]])),
  name: (r.name ?? '').trim(), subject: (r.subject ?? '').trim(), note: (r.note ?? '').trim(),
});
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const plural = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
export const joined = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
export const formatsLabel = (f) => [f?.pdf && 'PDF', f?.xlsx && 'Excel'].filter(Boolean).join(' + ');
export const timeLabel = (hhmm) => {
  if (!/^\d\d:\d\d$/.test(hhmm ?? '')) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
export function scheduleLabel(s) {
  const at = timeLabel(s.time);
  if (s.every === 'monthly') return `Every month on the ${s.dayOfMonth === 'last' ? 'last day' : ordinal(s.dayOfMonth)} at ${at}`;
  if (s.every === 'daily' && s.days.length === 7) return `Every day at ${at}`;
  const days = WEEK.filter((d) => s.days.includes(d)).map((d) => (s.days.length > 2 ? DAYS[d].slice(0, 3) : DAYS[d]));
  return `Every ${joined(days) || 'week'} at ${at}`;
}
const sectionsOf = (options, kind) => (options?.groups ?? []).filter((g) => g.kind === kind).flatMap((g) => g.sections);
/** Splits what is ticked into report parts and extra Excel sheets. A key the server no longer offers counts as neither. */
export const ticked = (r, options) => ({ parts: sectionsOf(options, 'parts').filter((s) => r.sections.includes(s.key)), sheets: sectionsOf(options, 'sheets').filter((s) => r.sections.includes(s.key)) });
/** The whole report in one sentence: used by the list row and the editor, so the two always agree. */
export function sentence(r, options, userId) {
  const { parts, sheets } = ticked(r, options);
  const what = [parts.length ? plural(parts.length, 'part') : '', ...sheets.map((s) => s.label.toLowerCase()), r.loginHistory ? 'login history' : ''].filter(Boolean).join(', ');
  const { mode, partners, people } = r.about;
  const about = mode === 'chosen' ? [options?.usesPartners && partners.length ? plural(partners.length, options.scopeWord, options.scopeWordPlural) : '', people.length ? `${plural(people.length, 'person', 'people')} picked` : ''] : [];
  const by = r.createdBy === undefined ? '' : !r.createdBy ? 'owner has no account' : String(r.createdBy._id) === String(userId) ? 'by you' : `by ${r.createdBy.name}`;
  const files = formatsLabel(r.formats);
  return [what, ...about, files && `${files} attached`, by].filter(Boolean).join(' · ');
}

/** "Daily", "Weekly" and "Monthly" in a name or subject follow the schedule and keep their case. */
export function followCadence(text, every) {
  const word = CADENCE[every];
  return (text ?? '').replace(/\b(daily|weekly|monthly)\b/gi, (m) => (m === m.toUpperCase() ? word.toUpperCase() : m[0] === m[0].toUpperCase() ? word : word.toLowerCase()));
}

/** Splits pasted text into addresses and says exactly which ones were not added, and why. */
export function addRecipients(current, text, limit) {
  const list = [...current];
  const problems = [];
  for (const raw of text.split(/[\s,;]+/).map((t) => t.replace(/^[<"']+|[>"'.]+$/g, '')).filter(Boolean)) {
    const address = raw.toLowerCase();
    if (!EMAIL.test(address)) problems.push(`"${raw}" is not an email address.`);
    else if (list.includes(address)) problems.push(`${address} is already on the list.`);
    else if (list.length >= limit) problems.push(`${address} was not added. A report can go to ${limit} people at most. For more, use one mailing list address.`);
    else list.push(address);
  }
  return { list, problems };
}

/** Where a problem the server found is shown. */
export const FIELD_STEP = { 'about.partners': [0, 'about'], 'about.people': [0, 'about'], sections: [0, 'sections'], 'loginHistory.from': [0, 'loginDates'], recipients: [1, 'recipients'], 'schedule.days': [2, 'days'], 'schedule.time': [2, 'time'], name: [3, 'name'], subject: [3, 'subject'], note: [3, 'note'], formats: [3, 'formats'] };

/** What stops this report from being saved. Each problem names its step and field, so it can be shown right there. */
export function problemsOf(r, options) {
  const out = [];
  const add = (step, field, message) => out.push({ step, field, message });
  const { parts, sheets } = ticked(r, options);
  const { limits, usesPartners, scopeWord } = options;
  if (r.about.mode === 'chosen') {
    if (usesPartners && !r.about.partners.length) add(0, 'about', `Choose at least one ${scopeWord}, or change the report to cover everyone.`);
    if (!usesPartners && !r.about.people.length) add(0, 'about', 'Choose at least one person, or change the report to cover everyone.');
    if (r.about.partners.length > limits.partners) add(0, 'about', `Choose ${limits.partners} ${options.scopeWordPlural} or fewer.`);
    if (r.about.people.length > limits.people) add(0, 'about', `Choose ${limits.people} people or fewer.`);
  }
  if (!parts.length && !sheets.length && !r.loginHistory) add(0, 'sections', 'Choose at least one part or one extra Excel sheet. A report with nothing in it has nothing to send.');
  const l = r.loginHistory;
  if (l?.dates === 'custom') {
    if (!l.from || !l.to) add(0, 'loginDates', 'Choose both a start and an end date.');
    else if (l.from > l.to) add(0, 'loginDates', 'The start date is after the end date.');
    else if ((new Date(l.to) - new Date(l.from)) / 864e5 >= limits.customDays) add(0, 'loginDates', `Choose ${limits.customDays} days or fewer.`);
  }
  if (!r.recipients.length) add(1, 'recipients', 'Add at least one email address.');
  if (r.schedule.every !== 'monthly' && !r.schedule.days.length) add(2, 'days', 'Choose at least one day.');
  if (!/^\d\d:\d\d$/.test(r.schedule.time ?? '')) add(2, 'time', 'Choose a time.');
  if (!r.name.trim()) add(3, 'name', 'Give the report a name.');
  if (!r.formats.pdf && !r.formats.xlsx) add(3, 'formats', 'Choose PDF, Excel, or both.');
  else if ((l || sheets.length) && !r.formats.xlsx) add(3, 'formats', 'The extra sheets are Excel sheets. Tick Excel.');
  else if (r.formats.pdf && !parts.length && (l || sheets.length)) add(3, 'formats', 'The PDF needs at least one part. Tick a part in step 1, or untick PDF in step 4 to send Excel only.');
  return out;
}
