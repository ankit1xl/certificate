/* featureos:scheduled-reports-module@1.0.8 */
import env from '../../config/env.js';
import Course from '../../models/Course.js';
import Enrollment from '../../models/Enrollment.js';
import ExamAttempt from '../../models/ExamAttempt.js';
import LoginHistory from '../../models/LoginHistory.js';
import Session from '../../models/Session.js';
import Student from '../../models/Student.js';
import { customPeriod, lastDays, longDate, timeLabel } from './schedule.js';
import { ownRows } from './scope.js';
import { duration, number, plural } from './words.js';

export const MAX_LOGIN_ROWS = 20_000;
/** People sign in to one product here, so there is one, named by its address. */
export const PRODUCT = { key: 'platform', label: new URL(env.APP_URL).host };
const DAY = 86_400_000;
const groupBy = (list, by) => { const m = new Map(); for (const x of list) { const k = by(x); if (m.has(k)) m.get(k).push(x); else m.set(k, [x]); } return m; };
const REASONS = { bad_credentials: 'wrong password', locked: 'blocked after too many attempts', inactive: 'account turned off' };

/** Families only. The raw browser string never leaves this function. */
export function device(ua) {
  if (!ua) return null;
  const os = /iPhone|iPad|iOS/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : null;
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : null;
  const kind = /iPad|Tablet/.test(ua) ? 'Tablet' : /Mobi|iPhone|Android/.test(ua) ? 'Phone' : os ? 'Computer' : null;
  return [kind, browser, os].filter(Boolean).join(' · ') || 'Other';
}
export function loginWindow(filter, period, madeAt, tz) {
  if (filter.dates === 'custom') return customPeriod(filter.from, filter.to, tz);
  if (filter.dates === 'last30') return lastDays(30, madeAt, tz);
  return period;
}

/** Everyone the report is about, once each, under the first of their chosen partners by name. */
export async function reportPeople(scope) {
  const links = await Enrollment.find(ownRows(scope)).select('partner student course status createdAt').lean();
  const [docs, courses] = await Promise.all([Student.find({ _id: { $in: [...new Set(links.map((l) => String(l.student)))] } }).select('user name email createdAt deletedAt isActive').lean(), Course.find({ _id: { $in: [...new Set(links.map((l) => String(l.course)))] } }).select('title').lean()]);
  const titles = new Map(courses.map((c) => [String(c._id), c.title]));
  const people = new Map();
  for (const partner of scope.docs) {
    for (const l of links.filter((x) => x.partner?.equals(partner._id))) {
      const id = String(l.student);
      const p = people.get(id) ?? { id, partnerId: String(partner._id), partner: partner.organizationName, partners: new Set(), courses: new Set(), joined: l.createdAt };
      p.partners.add(String(partner._id));
      p.courses.add(titles.get(String(l.course)) ?? 'Deleted course');
      if (l.createdAt < p.joined) p.joined = l.createdAt;
      people.set(id, p);
    }
  }
  for (const d of docs) { const p = people.get(String(d._id)); if (p) Object.assign(p, { user: d.user && String(d.user), name: d.name || 'Deleted member', email: d.email, leftAt: d.deletedAt ?? null, off: d.isActive === false }); }
  const order = new Map(scope.docs.map((d, i) => [String(d._id), i]));
  return [...people.values()].map((p) => ({ name: 'Deleted member', email: null, user: null, leftAt: null, ...p, courses: [...p.courses].sort() }))
    .sort((a, b) => order.get(a.partnerId) - order.get(b.partnerId) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
/** Active = signed in, or started an exam, in the 30 days before the report's end. */
export async function addActivity(people, end) {
  const users = people.map((p) => p.user).filter(Boolean);
  const [logins, attempts] = await Promise.all([
    LoginHistory.aggregate([{ $match: { user: { $in: users.map((u) => LoginHistory.schema.path('user').cast(u)) }, success: true, createdAt: { $lt: end } } }, { $group: { _id: '$user', last: { $max: '$createdAt' } } }]),
    ExamAttempt.aggregate([{ $match: { student: { $in: people.map((p) => ExamAttempt.schema.path('student').cast(p.id)) }, startedAt: { $lt: end } } }, { $group: { _id: '$student', last: { $max: '$startedAt' } } }]),
  ]);
  const a = new Map(logins.map((l) => [String(l._id), l.last])); const b = new Map(attempts.map((l) => [String(l._id), l.last]));
  for (const p of people) {
    const [x, y] = [a.get(p.user), b.get(p.id)];
    p.last = x && y ? new Date(Math.max(x, y)) : x ?? y ?? null;
    p.left = Boolean(p.leftAt && p.leftAt < end);
    p.status = p.left ? 'Left' : p.last && p.last >= new Date(end - 30 * DAY) ? 'Active' : 'Quiet';
  }
  return people;
}

const wantsResult = (results) => (results === 'both' ? {} : { success: results !== 'failed' });
const matchLogins = (people, filter, window) => ({ user: { $in: people.map((p) => p.user).filter(Boolean).map((u) => LoginHistory.schema.path('user').cast(u)) }, createdAt: { $gte: window.from, $lt: window.to }, ...wantsResult(filter.results) });
/** One count, through the index on the person. Attempts made before the account existed carry only an email and are read apart. */
export async function countLogins(people, filter, window, tz) {
  const day = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: tz } };
  const rows = await LoginHistory.aggregate([
    { $match: matchLogins(people, filter, window) },
    { $group: { _id: { user: '$user', day }, ok: { $sum: { $cond: ['$success', 1, 0] } }, failed: { $sum: { $cond: ['$success', 0, 1] } } } },
    { $group: { _id: '$_id.user', ok: { $sum: '$ok' }, failed: { $sum: '$failed' }, days: { $sum: { $cond: [{ $gt: ['$ok', 0] }, 1, 0] } }, failedDays: { $sum: { $cond: [{ $gt: ['$failed', 0] }, 1, 0] } } } },
  ]);
  const by = new Map(rows.map((r) => [String(r._id), r]));
  if (filter.results !== 'success') {
    const early = await LoginHistory.aggregate([{ $match: { user: null, email: { $in: people.map((p) => p.email).filter(Boolean) }, success: false, createdAt: { $gte: window.from, $lt: window.to } } }, { $group: { _id: { email: '$email', day }, n: { $sum: 1 } } }]);
    const mail = new Map(people.map((p) => [p.email, p.user]));
    for (const e of early) { const u = mail.get(e._id.email); const r = by.get(u) ?? { ok: 0, failed: 0, days: 0, failedDays: 0 }; r.failed += e.n; r.failedDays += 1; by.set(u, r); }
  }
  return new Map(people.map((p) => [p.id, by.get(p.user) ?? { ok: 0, failed: 0, days: 0, failedDays: 0 }]));
}

const DATES = { report: 'the same dates as the report', last30: 'the 30 days before this email', custom: 'custom dates' };
export const loginSentence = (n, people, filter, window) => `${plural(n.ok + n.failed, filter.results === 'failed' ? 'failed login' : 'login')} of ${plural(people, 'person', 'people')}, ${window.label} (${DATES[filter.dates]}). ${{ success: 'Successful logins only.', failed: 'Failed logins only.', both: `${number(n.ok)} logged in and ${number(n.failed)} failed.` }[filter.results]}`;

/** Totals only: enough for the email, the PDF and the builder's size check. */
export async function loginTotals(people, filter, window, tz) {
  const counts = await countLogins(people, filter, window, tz);
  const n = { ok: 0, failed: 0 };
  for (const c of counts.values()) { n.ok += c.ok; n.failed += c.failed; }
  return { counts, n, all: n.ok + n.failed, sentence: loginSentence(n, people.length, filter, window) };
}

const describe = (c, results) => {
  const ok = `${plural(c.ok, results === 'both' ? 'logged in' : 'login', results === 'both' ? 'logged in' : 'logins')} on ${plural(c.days, 'day')}`;
  const bad = results === 'both' ? `${number(c.failed)} failed` : `${plural(c.failed, 'failed login')} on ${plural(c.failedDays, 'day')}`;
  return results === 'both' ? `${ok} · ${bad}` : results === 'failed' ? bad : ok;
};
/** The rows of the Login history sheet: partner, then each person's logins, then their counts. */
export async function loginRows(people, filter, window, tz, totals) {
  const list = await LoginHistory.find(matchLogins(people, filter, window)).select('user success reason userAgent createdAt').sort({ user: 1, createdAt: 1 }).limit(MAX_LOGIN_ROWS).lean();
  const byUser = groupBy(list, (l) => String(l.user));
  const sessions = filter.extras.includes('duration') && list.length
    ? groupBy(await Session.find({ user: { $in: [...byUser.keys()] }, createdAt: { $gte: new Date(window.from - 120_000), $lt: new Date(window.to.getTime() + 600_000) } }).select('user createdAt rotatedAt revokedAt').sort({ createdAt: 1 }).lean(), (s) => String(s.user)) : new Map();
  const spent = (l) => {
    const s = (sessions.get(String(l.user)) ?? []).find((x) => x.createdAt - l.createdAt >= -120_000 && x.createdAt - l.createdAt <= 600_000);
    const end = s && (s.revokedAt ?? s.rotatedAt);
    return end ? duration(end - s.createdAt) : 'Not sent';
  };
  const rows = [];
  for (const [partner, members] of groupBy(people, (p) => p.partner)) {
    const n = members.reduce((s, p) => ({ ok: s.ok + totals.counts.get(p.id).ok, failed: s.failed + totals.counts.get(p.id).failed }), { ok: 0, failed: 0 });
    const count = { success: plural(n.ok, 'login'), failed: plural(n.failed, 'failed login'), both: `${number(n.ok)} logged in · ${number(n.failed)} failed` }[filter.results];
    rows.push({ kind: 'partner', text: `${partner} · ${plural(members.length, 'person', 'people')} · ${count}` });
    for (const p of members) {
      const base = { partner: p.partner, person: p.name, email: p.email };
      for (const l of byUser.get(p.user) ?? []) rows.push({ kind: 'login', ...base, product: PRODUCT.label, at: l.createdAt, date: longDate(l.createdAt, tz), time: timeLabel(l.createdAt, tz), result: l.success ? '✓ Logged in' : `✗ Failed — ${REASONS[l.reason] ?? 'account not active'}`, method: 'Password', ...(filter.extras.includes('device') && { device: device(l.userAgent) ?? 'Not sent' }), ...(filter.extras.includes('duration') && { duration: l.success ? spent(l) : 'Not sent' }) });
      const c = totals.counts.get(p.id);
      const any = filter.results === 'success' ? c.ok : filter.results === 'failed' ? c.failed : c.ok + c.failed;
      if (!any) rows.push({ kind: 'none', ...base, text: filter.results === 'failed' ? 'No failed logins in this period' : 'No logins in this period' });
      else rows.push({ kind: 'product', ...base, product: PRODUCT.label, text: `${PRODUCT.label} — ${describe(c, filter.results)}` }, { kind: 'total', ...base, text: `Total — ${describe(c, filter.results)}` });
    }
  }
  return { rows, capped: totals.all > list.length && list.length === MAX_LOGIN_ROWS };
}

const cache = new Map();
/** What the sign-in log really holds for this caller. Stops at the first match and is kept for five minutes. */
export async function loginAvailability(caller, scope) {
  const id = String(caller.partner?._id ?? 'platform');
  const kept = cache.get(id);
  if (kept?.until > Date.now()) return kept.value;
  const since = new Date(Date.now() - 90 * DAY);
  const who = { ...(caller.partner && { user: { $in: await scope.userIds() } }), createdAt: { $gte: since } };
  const [logins, agent, session] = await Promise.all([
    LoginHistory.countDocuments({ ...who, success: true }, { limit: 100_000 }), LoginHistory.exists({ ...who, userAgent: { $type: 'string' } }), Session.exists({ rotatedAt: { $ne: null }, ...(caller.partner && { user: who.user }) }),
  ]);
  const has = (ok, what) => ({ available: Boolean(ok), reason: ok ? `Sent by ${PRODUCT.label}.` : `Not available: ${PRODUCT.label} does not send ${what}.` });
  const value = {
    products: [{ ...PRODUCT, logins90: logins, note: logins >= 100_000 ? '100,000+' : null }], results: { success: { available: true, reason: `Sent by ${PRODUCT.label}.` }, failed: { available: true, reason: `Sent by ${PRODUCT.label}, with the reason.` } },
    extras: [{ key: 'device', label: 'Device & browser', ...has(agent, 'device details') }, { key: 'country', label: 'Country', ...has(false, 'the country') }, { key: 'duration', label: 'Time spent', ...has(session, 'how long a session lasted') }],
    placeNote: 'IP addresses are never put in a report. Place could only ever be the country, and it is not recorded.',
  };
  cache.set(id, { until: Date.now() + (env.isTest ? 0 : 5 * 60_000), value });
  return value;
}

