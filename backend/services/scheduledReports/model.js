/* featureos:scheduled-reports-module@1.0.8 */
// Turns a report's settings into one plain object. The email, PDF, workbook, preview and shared page are all drawn from it.
import { can } from '../../middleware/roleMiddleware.js';
import { buildBoard, buildPartnerBoard, loadBoard, loadPartnerFacts, PARTNER_COLUMNS } from './board.js';
import { addActivity, loginRows, loginTotals, loginWindow, MAX_LOGIN_ROWS, PRODUCT, reportPeople } from './logins.js';
import { buildSubject, CADENCE, fileName, periodFor, scheduleSentence, stamp, zoneName } from './schedule.js';
import { makeScope, mayListPeople, sectionBlock, workspace } from './scope.js';
import { runSection, SECTIONS, SHEETS } from './sections.js';
import { number, plural, ratio, rateLine } from './words.js';

export const TAGLINE = 'courses, exams and certificates';

const loginAbout = (window) => [
  ['What it shows', `Every login of every person in this report, ${window.label}: which day, what time, and whether it worked.`], ['Why it matters', 'It shows who really uses the product, not only who has an account.'], ['Where the data comes from', 'The sign-in log behind each person\'s Security page. It is kept for 180 days.'],
  ['How it is worked out', 'A login belongs to a person through their account, or through their email where the attempt came before the account. Logouts, password resets and sign-ups are not logins. Days are counted once, however many logins they hold.'], ['How to read it', 'Rows are grouped by partner, then person. Press + or − at the left edge to open or fold a person\'s logins.'],
  ['Place', 'IP addresses are never included, and the country is not recorded, so there is no place column.'], ['Same number elsewhere in the app', 'Each person\'s Security page lists their own logins, from the same log.'], ['What "Not sent" means', 'The product did not record it for that login. It does not mean zero.'],
];

export async function buildModel(report, caller, { at = new Date(), madeAt = at, test = false, listLogins = true } = {}) {
  const tz = report.schedule.timezone; const period = periodFor(report.schedule, at); const scope = await makeScope(report, caller);
  const { product, workspace: place } = await workspace(caller);
  const madeLabel = `${stamp(madeAt, tz)} (${zoneName(tz)})`;
  const ctx = { period, scope, caller, tz, madeAt, madeLabel, every: report.schedule.every, rowLimits: report.rowLimits, can: (p) => can(caller.user, p) };
  const mode = scope.chosen ? 'chosen' : 'all';
  // A part the owner may no longer see, or that this mode cannot carry, is left out and named rather than failing the send.
  const dropped = []; const usable = (def) => { const ok = def && !sectionBlock(def, caller) && !(mode === 'chosen' && def.only === 'platform'); if (!ok) dropped.push(def?.label ?? 'a part that no longer exists'); return ok; };
  const asked = report.sections ?? [];
  const sections = []; const files = { pdf: Boolean(report.formats?.pdf), xlsx: Boolean(report.formats?.xlsx) };
  for (const key of asked) {
    if (SHEETS.some((s) => s.key === key)) continue;
    const def = SECTIONS.find((s) => s.key === key);
    if (usable(def)) sections.push(await runSection(def, ctx));
  }
  const sheetKeys = scope.chosen ? asked.filter((k) => { const def = SHEETS.find((s) => s.key === k); return def && usable(def) && (k !== 'by-person' || mayListPeople(caller)); }) : [];
  const wantsLogins = scope.chosen && report.loginHistory && mayListPeople(caller) ? { extras: [], results: 'success', dates: 'report', ...report.loginHistory } : null;
  const people = scope.chosen ? await addActivity(await reportPeople(scope), period.to) : [];
  const window = wantsLogins && loginWindow(wantsLogins, period, at, tz);
  const totals = wantsLogins && await loginTotals(people, wantsLogins, window, tz);

  const meta = { workspace: place, name: report.name || 'Report' };
  const partnerFacts = scope.chosen ? await loadPartnerFacts(ctx, people) : null;
  const board = scope.chosen ? buildPartnerBoard(partnerFacts, people, ctx, meta) : buildBoard(await loadBoard(ctx), ctx, meta);

  const col = (key, label, type, note, width) => ({ key, label, type, note, width });
  const sheets = sheetKeys.map((key) => {
    const base = [['Why it matters', key === 'by-partner' ? 'It puts the chosen partners side by side.' : 'It says who is active, who has gone quiet and who left.'], ['Where the data comes from', 'Students, their enrollments, the sign-in log and exam attempts.'], ['What "—" means', 'Not known. It does not mean zero.']];
    if (key === 'by-partner') {
      const rows = partnerFacts.rows.map((r) => ({ ...r, rate: ratio(r.active, r.people) })); const [a, b] = [rows.reduce((s, r) => s + r.active, 0), rows.reduce((s, r) => s + r.people, 0)];
      return { key, label: 'By partner', figure: number(rows.length), meaning: 'partners compared', sentence: `${plural(rows.length, 'partner')} compared, ${period.label}.`, formulas: [rateLine('Activity', ['people active in 30 days', a], ['people with an account', b])],
        lines: [['What it shows', 'One row per chosen partner with its people, certificates and payments.'], ...base, ['With this report\'s numbers', rateLine('Activity', ['people active in 30 days', a], ['people with an account', b])], ['Same number elsewhere in the app', 'Paid uses the same rule as Reports > Partner performance.']], tables: [{ title: 'By partner', total: rows.length, rows, columns: PARTNER_COLUMNS(partnerFacts.money).map((c) => col(...c)) }] };
    }
    const f = wantsLogins?.results; const counts = (p) => totals.counts.get(p.id);
    const loginCols = !wantsLogins ? [] : [...(f !== 'failed' ? [col('logins', 'Logins (total)', 'number', `Successful logins, ${window.label}.`), col('loginsBy', 'Logins by product', 'text', 'The same, for each product.', 28)] : []), ...(f !== 'success' ? [col('failed', 'Failed (total)', 'number', `Failed logins, ${window.label}.`), col('failedBy', 'Failed by product', 'text', 'The same, for each product.', 28)] : [])];
    const rows = people.map((p) => ({ name: p.name, email: p.email, partner: p.partner, courses: p.courses.join(', '), status: p.status, why: p.left ? `Left on ${stamp(p.leftAt, tz).split(',')[0]}.` : p.status === 'Active' ? 'Signed in or started an exam in the last 30 days.' : p.last ? 'No sign-in or exam in the last 30 days.' : 'Has never signed in.', last: p.last, joined: p.joined, left: p.left ? p.leftAt : null, ...(wantsLogins && { logins: counts(p).ok, loginsBy: counts(p).ok ? `${PRODUCT.label} ${counts(p).ok}` : 'No logins', failed: counts(p).failed, failedBy: counts(p).failed ? `${PRODUCT.label} ${counts(p).failed}` : 'No failed logins' }) }));
    const n = (s) => rows.filter((r) => r.status === s).length; const line = `People = active (${number(n('Active'))}) + gone quiet (${number(n('Quiet'))}) + left (${number(n('Left'))}) = ${number(rows.length)}`;
    return { key, label: 'By person', figure: number(rows.length), meaning: 'people listed', sentence: rows.length ? `${plural(rows.length, 'person', 'people')}: ${number(n('Active'))} active, ${number(n('Quiet'))} gone quiet, ${number(n('Left'))} left.` : 'Nobody is enrolled for these partners yet.', formulas: [line],
      lines: [['What it shows', 'One row per person in this report. Someone enrolled by two chosen partners is listed once, under the first by name.'], ...base, ['With this report\'s numbers', line], ...(wantsLogins ? [['Login counts', `They cover ${window.label}, the same dates and choice as Login history.`]] : []), ['Same number elsewhere in the app', 'The Students screen lists the same people, without the deleted ones.']],
      tables: [{ title: 'By person', total: rows.length, rows, columns: [col('name', 'Name', 'text', 'The person\'s name.', 26), col('email', 'Email', 'text', 'The address on their account.', 30), col('partner', 'Partner', 'text', 'The partner who enrolled them.', 28), col('courses', 'Courses', 'text', 'Every course they are enrolled in.', 34), col('status', 'Status', 'status', 'Active, Quiet or Left.'), col('why', 'Why this status', 'text', 'What makes them active, quiet or left.', 34), col('last', 'Last activity', 'datetime', 'The last sign-in or exam before the dates ended.'), col('joined', 'Joined', 'date', 'The day a chosen partner first enrolled them.'), col('left', 'Left', 'date', 'The day the account was deleted. "—" when it still exists.'), ...loginCols] }] };
  });

  let login = null;
  if (wantsLogins) {
    const listed = listLogins ? await loginRows(people, wantsLogins, window, tz, totals) : { rows: [], capped: false };
    login = { filter: wantsLogins, window: window.label, sentence: totals.sentence, count: totals.all, people: people.length, about: loginAbout(window), rows: listed.rows,
      notes: [...(listed.capped ? [`Only the first ${number(MAX_LOGIN_ROWS)} logins are listed. The counts under each person still include every login.`] : [])] };
  }
  const named = { name: meta.name, only: scope.only, period };
  const subject = buildSubject({ subject: report.subject, name: report.name, only: scope.only, period, madeAt, timezone: tz, test });
  // Empty means nothing happened in any part, sheet or login list.
  const empty = sections.every((s) => s.empty) && !(login?.count) && !(sheets.length && people.length);
  return {
    product, tagline: TAGLINE, workspace: place, name: meta.name, ...subject, period: { from: period.from, to: period.to, label: period.label, key: period.key, versus: period.versus }, tz, madeAt, madeLabel, every: report.schedule.every, cadence: `${CADENCE[report.schedule.every]} report`, scheduleLabel: scheduleSentence(report.schedule),
    covers: scope.covers, short: scope.short, chosen: scope.chosen, noPartners: scope.chosen && !scope.partners.length, missing: scope.missing, note: report.note?.trim() || null, sections, sheets, login, board, dropped, empty, files: { pdf: files.pdf && sections.length > 0, xlsx: files.xlsx }, fileNames: { pdf: fileName(named, 'pdf'), xlsx: fileName(named, 'xlsx') },
  };
}
