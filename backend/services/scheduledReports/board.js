/* featureos:scheduled-reports-module@1.0.8 */
// The Summary board. loadBoard reads the records; buildBoard is pure, so the file, the preview and the tests share one answer.
import Certificate from '../../models/Certificate.js';
import Course from '../../models/Course.js';
import Enrollment from '../../models/Enrollment.js';
import ExamAttempt from '../../models/ExamAttempt.js';
import LoginHistory from '../../models/LoginHistory.js';
import Partner from '../../models/Partner.js';
import Payment from '../../models/Payment.js';
import Student from '../../models/Student.js';
import { can } from '../../middleware/roleMiddleware.js';
import { OPEN_STATUSES, PAID_STATUSES } from '../paymentService.js';
import * as charts from './charts.js';
import { CADENCE, dateLabel, stamp, wallClock, zoneName } from './schedule.js';
import { ownRecords, ownRows } from './scope.js';
import { capital, number, pct, plural, rateLine, ratio, rupees, sumLine } from './words.js';

const { C } = charts;
const DAY = 86_400_000;
export const CAP = 20_000;
export const OVERDUE_DAYS = 30; // not finished this long after enrolling
export const CERT_DAYS = 7; // finished this long ago with the certificate still missing
const TYPES = ['attendance', 'completion', 'expert'];

export const rateVerdict = (r) => (r === null ? 'none' : r >= 0.88 ? 'ok' : r >= 0.78 ? 'watch' : 'bad');
export const shareVerdict = (n, all) => (!all ? 'none' : n === 0 ? 'ok' : n / all >= 0.1 ? 'bad' : 'watch');
const VERDICT = { none: 'Not counted', ok: 'On track', watch: 'Watch', bad: 'Needs attention' };
const RANK = ['none', 'ok', 'watch', 'bad'];
const slate = (v) => (v === 'none' ? 'slate' : v);

export async function loadBoard(ctx) {
  const { scope, caller, period } = ctx;
  const may = (p) => Boolean(caller.partner) || can(caller.user, p);
  const lean = (q) => q.limit(CAP).lean();
  const seeLearning = may('students.view'); const seeCerts = may('certificates.view'); const seeExams = may('exams.view');
  const own = ownRows(scope);
  const [enrollments, certificates] = await Promise.all([
    seeLearning ? lean(Enrollment.find({ $and: [own, { status: { $in: ['active', 'completed'] }, createdAt: { $lt: period.to } }] }).select('student course partner status progressPercent sessionsAttended completedAt createdAt entitlements').sort({ createdAt: -1 })) : [],
    seeLearning && seeCerts ? lean(Certificate.find({ $and: [own, { isCurrent: true, issueDate: { $lt: period.to } }] }).select('enrollment type status issueDate').sort({ issueDate: -1 })) : [],
  ]);
  const ids = [...new Set(enrollments.map((e) => String(e.student)))];
  const [students, courses, partners, attempts] = await Promise.all([
    Student.find({ _id: { $in: ids } }).select('name user').lean(), Course.find({ _id: { $in: [...new Set(enrollments.map((e) => String(e.course)))] } }).select('title').lean(),
    scope.many ? Partner.find({ _id: { $in: [...new Set(enrollments.map((e) => e.partner && String(e.partner)).filter(Boolean))] } }).select('organizationName').lean() : [],
    seeExams ? lean(ExamAttempt.find({ student: { $in: ids }, status: { $in: ['submitted', 'auto_submitted'] }, submittedAt: { $lt: period.to } }).select('student exam passed submittedAt enrollment').sort({ submittedAt: -1 })) : [],
  ]);
  const known = new Set(enrollments.map((e) => String(e._id)));
  const users = students.map((s) => s.user).filter(Boolean);
  const active = users.length ? (await LoginHistory.distinct('user', { user: { $in: users }, success: true, createdAt: { $gte: period.from, $lt: period.to } })).length : 0;
  const name = (list, field) => new Map(list.map((d) => [String(d._id), d[field]]));
  return {
    enrollments, certificates: certificates.filter((c) => known.has(String(c.enrollment))), attempts: attempts.filter((a) => known.has(String(a.enrollment))), students: name(students, 'name'), courses: name(courses, 'title'), partners: name(partners, 'organizationName'),
    active, capped: [enrollments, certificates, attempts].some((l) => l.length === CAP), seeLearning, seeCerts: seeLearning && seeCerts, seeExams: seeLearning && seeExams,
  };
}

const note = (label, from, to, text) => ({ label, from, to: to ?? from, note: text });
const rateCell = (r) => (r === null ? '—' : { v: r, fmt: '0%', tone: rateVerdict(r) });
const bad = (n) => ({ v: n, ...(n > 0 && { color: C.redText, bold: true }) });
const topDate = (d, tz) => ({ v: wallClock(d, tz), fmt: 'ddd d mmm yyyy", "h:mm AM/PM' });

function aboutTable(ctx, meta) {
  const last = new Date(ctx.period.to.getTime() - 60_000);
  return { title: 'About this report', columns: [note('Setting', 1, 1, 'What the row says.'), note('Value', 2, 8, 'Its value for this report.')], rows: [
    ['Workspace', meta.workspace], ['Covers', ctx.scope.covers], ['Report', meta.name], ['Period from', topDate(ctx.period.from, ctx.tz)], ['Period to', topDate(last, ctx.tz)], ['Made', topDate(ctx.madeAt, ctx.tz)], ['Timezone', `${zoneName(ctx.tz)} (${ctx.tz})`],
  ] };
}
const glance = (tiles) => ({ title: 'At a glance: how each number is worked out', columns: [note('Card', 1, 1, 'The tile at the top of this sheet.'), note('Figure', 2, 2, 'The figure on the tile.'), note('What it counts', 3, 4, 'What the figure is a count or a share of.'), note('Formula with numbers', 5, 8, 'How it is worked out, with this report\'s numbers.')], rows: tiles.map((t) => [t.label, { v: t.value ?? t.figure, ...(t.fmt && { fmt: t.fmt }) }, t.counts, t.formula]) });
const keyPoints = (points) => ({ title: 'Key points', columns: [note('What to look at', 1, 8, 'The five things to read first.')], left: true, wrap: true, rows: points.map(([mark, color, words]) => [{ v: `${mark} ${words}`, rich: [{ text: `${mark}  `, color, bold: true }, { text: words, color: C.ink }], align: 'left' }]) });
const notesTable = (rows) => ({ title: 'Notes', small: true, columns: [note('Topic', 1, 1, 'The word or picture explained.'), note('What it means', 2, 8, 'Its meaning in this report.')], rows: rows.map(([t, m]) => [{ v: t, bold: true, color: C.navy }, { v: m, color: C.ink2, align: 'left' }]) });
const head = (ctx, meta) => ({ title: `${meta.workspace} — ${meta.name}`, line2: `${ctx.scope.covers} · ${CADENCE[ctx.every]} report · ${ctx.period.label} · Made ${stamp(ctx.madeAt, ctx.tz)} (${zoneName(ctx.tz)})` });

const track = (now, before) => (before === null || now === null ? 'No earlier figure to compare with' : Math.round(now * 100) === Math.round(before * 100) ? `No change on last week (${pct(before)})` : `${now > before ? 'Up' : 'Down'} from ${pct(before)} last week`);
const moved = (now, before) => (now === before ? `No change on last week (${number(before)})` : `${now > before ? 'Up' : 'Down'} from ${number(before)} last week`);
const BUCKETS = [['1–7 days', 1, 7], ['8–30 days', 8, 30], ['31–60 days', 31, 60], ['Over 60 days', 61, Infinity]];
const bucket = (list) => BUCKETS.map(([, a, b]) => list.filter((d) => d >= a && d <= b).length);

function facts(d, ctx) {
  const T = ctx.period.to; const week = new Date(T - 7 * DAY);
  const certs = new Map(d.certificates.map((c) => [`${c.enrollment}:${c.type}`, c]));
  const doneAt = (e, at) => e.status === 'completed' && (!e.completedAt || e.completedAt < at);
  const lateA = (e, at) => (doneAt(e, at) ? 0 : Math.max(0, Math.floor((at - e.createdAt) / DAY) - OVERDUE_DAYS));
  const items = d.enrollments.map((e) => {
    const done = doneAt(e, T);
    const checks = !d.seeCerts ? [] : e.entitlements.filter((x) => x.status === 'active').map((x) => {
      const c = certs.get(`${e._id}:${x.certificateType}`);
      const state = c ? (c.status === 'valid' ? 'issued' : 'revoked') : done ? 'waiting' : 'notDue';
      return { type: x.certificateType, state, at: c?.issueDate, opened: x.activatedAt, late: state === 'waiting' && e.completedAt ? Math.max(0, Math.floor((T - e.completedAt) / DAY) - CERT_DAYS) : 0 };
    });
    return { e, done, started: done || e.progressPercent > 0 || e.sessionsAttended > 0, late: lateA(e, T), lateBefore: e.createdAt < week ? lateA(e, week) : 0, doneBefore: doneAt(e, week), before: e.createdAt < week, checks, certified: done && checks.some((c) => c.state === 'issued') };
  });
  const tally = (list) => {
    const checks = list.flatMap((i) => i.checks); const n = (s) => checks.filter((c) => c.state === s).length;
    const due = n('issued') + n('revoked') + n('waiting');
    return { people: new Set(list.map((i) => String(i.e.student))).size, given: list.length, started: list.filter((i) => i.started).length, done: list.filter((i) => i.done).length, late: list.filter((i) => i.late > 0).length, certified: list.filter((i) => i.certified).length, checks: checks.length, issued: n('issued'), revoked: n('revoked'), waiting: n('waiting'), notDue: n('notDue'), due, lateB: checks.filter((c) => c.late > 0).length };
  };
  return { items, tally, week, T };
}
const rates = (t) => ({ a: ratio(t.done, t.given), b: ratio(t.issued, t.due) });

export function buildBoard(d, ctx, meta) {
  const { items, tally, week, T } = facts(d, ctx);
  const n = tally(items); const { a, b } = rates(n);
  const before = items.filter((i) => i.before); const doneBefore = before.filter((i) => i.doneBefore).length; const aBefore = ratio(doneBefore, before.length); const lateBefore = items.filter((i) => i.lateBefore > 0).length;
  const inP = (at, p = ctx.period) => at && at >= p.from && at < p.to;
  const checks = items.flatMap((i) => i.checks); const issuedNow = checks.filter((c) => c.state === 'issued' && inP(c.at)).length; const issuedBefore = checks.filter((c) => c.state === 'issued' && inP(c.at, ctx.period.previous)).length;
  const exam = (at) => { const m = new Map(); for (const x of d.attempts) if (x.submittedAt < at) { const k = `${x.student}:${x.exam}`; m.set(k, m.get(k) || x.passed === true); } return { of: m.size, passed: [...m.values()].filter(Boolean).length }; };
  const e = exam(T); const e0 = exam(week); const c = ratio(e.passed, e.of); const examsWeek = d.attempts.filter((x) => x.submittedAt >= week).length;
  const oldestB = Math.max(0, ...checks.map((x) => x.late)); const latesA = items.map((i) => i.late).filter(Boolean); const latesB = checks.map((x) => x.late).filter(Boolean);
  const none = d.seeLearning ? 'nothing enrolled yet' : 'no access to student records'; const noB = d.seeCerts ? 'no certificate due yet' : 'no access to certificates'; const noC = d.seeExams ? 'no exam taken yet' : 'no access to exams';
  const vA = rateVerdict(a); const vLateA = shareVerdict(n.late, n.given); const vB = rateVerdict(b); const vLateB = shareVerdict(n.lateB, n.checks); const vC = rateVerdict(c);

  const tiles = [
    { label: 'Courses completed', figure: pct(a), value: a, fmt: '0%', line1: n.given ? `${number(n.done)} of ${number(n.given)} · target 88%` : none, line2: track(a, aBefore), tone: slate(vA), counts: 'Enrollments where the student finished the course', formula: rateLine('Courses completed', ['enrollments completed', n.done], ['all paid enrollments', n.given]) },
    { label: 'Courses overdue', figure: n.given ? number(n.late) : '—', value: n.given ? n.late : null, line1: n.given ? `${pct(ratio(n.late, n.given))} of all enrollments` : none, line2: n.given ? moved(n.late, lateBefore) : 'Nothing to compare yet', tone: slate(vLateA), counts: `Enrollments not finished ${OVERDUE_DAYS} days after they started`, formula: rateLine('Overdue share', [`enrollments not finished after ${OVERDUE_DAYS} days`, n.late], ['all paid enrollments', n.given]) },
    { label: 'Certificates given', figure: pct(b), value: b, fmt: '0%', line1: n.due ? `${number(n.issued)} of ${number(n.due)} due` : noB, line2: `Issued this period: ${number(issuedNow)} (before: ${number(issuedBefore)})`, tone: slate(vB), counts: 'Certificates that are due and have been issued', formula: rateLine('Certificates given', ['valid certificates', n.issued], ['certificates due', n.due]) },
    { label: 'Certificates overdue', figure: n.checks ? number(n.lateB) : '—', value: n.checks ? n.lateB : null, line1: n.checks ? `${pct(ratio(n.lateB, n.checks))} of all certificates` : noB, line2: oldestB ? `Oldest: ${plural(oldestB, 'day')} late` : 'None is late', warn: oldestB > 0, tone: slate(vLateB), counts: `Certificates still missing ${CERT_DAYS} days after the course was finished`, formula: rateLine('Overdue certificates share', [`certificates missing after ${CERT_DAYS} days`, n.lateB], ['all certificates bought or granted', n.checks]) },
    { label: 'Exams passed', figure: pct(c), value: c, fmt: '0%', line1: e.of ? `${number(e.passed)} of ${number(e.of)} exam takers` : noC, line2: track(c, ratio(e0.passed, e0.of)), tone: slate(vC), counts: 'Students who passed an exam they took, best attempt', formula: rateLine('Exams passed', ['students who passed', e.passed], ['students who took an exam', e.of]) },
    { label: 'Students signed in', figure: n.people ? `${number(d.active)} of ${number(n.people)}` : '—', value: n.people ? d.active : null, line1: n.people ? 'people this period' : none, line2: `${plural(examsWeek, 'exam')} taken last week`, tone: 'slate', counts: 'Enrolled students who signed in during the dates', formula: rateLine('Students signed in', ['students who signed in', d.active], ['enrolled students', n.people]) },
  ].map((t) => (t.value === null ? { ...t, value: '—', fmt: undefined } : t));

  const steps = [{ label: 'Enrolled', n: n.given }, { label: 'Started', n: n.started }, { label: 'Completed', n: n.done }, ...(d.seeCerts ? [{ label: 'Certified', n: n.certified }] : [])];
  const missed = ['', 'enrolled but never started', 'started but did not finish', 'finished without a valid certificate'];
  const falls = steps.slice(1).map((s, i) => ({ at: i + 1, n: steps[i].n - s.n })); const worst = falls.reduce((x, y) => (y.n > x.n ? y : x), { n: 0 });
  const dropText = worst.n ? `Biggest drop: ${number(worst.n)} ${missed[worst.at]}` : null;

  const byPartner = ctx.scope.many; const groupWord = byPartner ? 'partner' : 'course';
  const groupKey = (i) => (byPartner ? String(i.e.partner ?? '') : String(i.e.course));
  const groupName = (k) => (byPartner ? (k ? d.partners.get(k) ?? 'Deleted partner' : 'No partner') : d.courses.get(k) ?? 'Deleted course');
  const members = new Map(); for (const i of items) { const k = groupKey(i); if (members.has(k)) members.get(k).push(i); else members.set(k, [i]); }
  const groups = [...members].map(([k, list]) => { const t = tally(list); return { name: groupName(k), ...t, ...rates(t), issuedNow: list.flatMap((i) => i.checks).filter((x) => x.state === 'issued' && inP(x.at)).length, givenNow: list.filter((i) => inP(i.e.createdAt)).length, doneNow: list.filter((i) => i.done && inP(i.e.completedAt)).length }; }).sort((x, y) => x.a - y.a || y.late - x.late || x.name.localeCompare(y.name));

  const lastDay = new Date(Date.UTC(ctx.period.last.y, ctx.period.last.m - 1, ctx.period.last.d)); const sinceMonday = (lastDay.getUTCDay() + 6) % 7;
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = new Date(T - (sinceMonday + 1 + (7 - i) * 7) * DAY); const end = i === 7 ? T : new Date(start.getTime() + 7 * DAY);
    const sofar = items.filter((x) => x.e.createdAt < end); const is = (at) => at && at >= start && at < end;
    return { label: dateLabel(new Date(start.getTime() + DAY / 2), ctx.tz).replace(/ \d+$/, ''), bars: [items.filter((x) => x.done && is(x.e.completedAt)).length, checks.filter((x) => x.state === 'issued' && is(x.at)).length], lines: [ratio(sofar.filter((x) => x.done && (!x.e.completedAt || x.e.completedAt < end)).length, sofar.length), ratio(sofar.filter((x) => x.done && x.checks.some((y) => y.state === 'issued' && y.at < end)).length, sofar.length)] };
  });
  const perType = TYPES.map((t) => { const l = checks.filter((x) => x.type === t); const k = (s) => l.filter((x) => x.state === s).length; return { type: t, all: l.length, issued: k('issued'), waiting: k('waiting'), revoked: k('revoked'), notDue: k('notDue'), late: l.filter((x) => x.late > 0).length, issuedNow: l.filter((x) => x.state === 'issued' && inP(x.at)).length, issuedBefore: l.filter((x) => x.state === 'issued' && inP(x.at, ctx.period.previous)).length, openedNow: l.filter((x) => inP(x.opened)).length }; });
  const bA = bucket(latesA); const bB = bucket(latesB);
  const statusParts = [{ label: 'Done', n: n.done, color: C.green }, { label: 'Started, not done', n: n.started - n.done, color: C.gold }, { label: 'Not started', n: n.given - n.started, color: C.light }];
  const shownGroups = groups.slice(0, 6);
  const pictures = [
    { key: 'status', title: 'Courses by status', svg: charts.donut({ title: 'Courses by status', sub: n.given ? `${plural(n.given, 'enrollment')} of ${plural(n.people, 'student')}` : capital(none), parts: statusParts, centre: pct(a), word: 'done', extra: { label: 'Overdue, any status', n: n.late, color: C.red } }), cells: [['Status', 'Enrollments'], ...statusParts.map((p) => [p.label, p.n]), ['Overdue, any status', n.late]] },
    { key: 'steps', title: 'From enrolled to certified', svg: charts.funnel({ title: 'From enrolled to certified', sub: 'Each step counts only people from the step before', steps, drop: worst.n ? { at: worst.at, text: dropText } : null }), cells: [['Step', 'Enrollments'], ...steps.map((s) => [s.label, s.n])] },
    { key: 'groups', title: `By ${groupWord}`, svg: charts.groupBars({ title: `By ${groupWord}`, sub: groups.length > 6 ? `Lowest 6 of ${groups.length}, overdue courses at the right` : 'Lowest first, overdue courses at the right', rows: shownGroups.map((g) => ({ label: g.name, a: g.a, b: g.b, right: g.late })), a: 'Completed', b: 'Certificates', noA: 'none yet', noB: 'no certificate due', rightLabel: 'Overdue', target: true, none: `Nothing enrolled by ${groupWord} yet` }), cells: [[capital(groupWord), 'Completed', 'Certificates given', 'Overdue'], ...shownGroups.map((g) => [g.name, rateCell(g.a), rateCell(g.b), g.late])] },
    { key: 'weeks', title: 'Last 8 weeks', svg: charts.weekly({ title: 'Last 8 weeks', sub: 'Weeks start on Monday. Bars count, lines are a share of all enrollments', weeks, bars: ['Completions', 'Certificates'], lines: ['completed', 'certified'] }), cells: [['Week from', 'Completions', 'Certificates', 'Completed %', 'Certified %'], ...weeks.map((w) => [w.label, ...w.bars, ...w.lines.map(rateCell)])] },
    { key: 'late', title: 'How late', svg: charts.buckets({ title: 'How late', sub: `${plural(n.late, 'course')} and ${plural(n.lateB, 'certificate')} past their time`, rows: BUCKETS.map(([label], i) => ({ label, bars: [bA[i], bB[i]] })), series: ['Courses', 'Certificates'] }), cells: [['Late by', 'Courses', 'Certificates'], ...BUCKETS.map(([label], i) => [label, bA[i], bB[i]])] },
    { key: 'types', title: 'By certificate type', svg: charts.stacked({ title: 'By certificate type', sub: `${plural(n.checks, 'certificate')} bought or granted`, rows: perType.map((t) => ({ label: capital(t.type), parts: [t.issued, t.waiting, t.revoked, t.notDue], late: t.late })), legend: ['Issued and valid', 'Course done, not issued', 'Revoked', 'Course not finished'] }), cells: [['Type', 'Issued', 'Not issued', 'Revoked', 'Course not finished', 'Overdue'], ...perType.map((t) => [capital(t.type), t.issued, t.waiting, t.revoked, t.notDue, t.late])] },
  ];

  const oversight = [
    ['Courses completed', a === null ? `— ${none}` : { v: a, fmt: '0%' }, 'Under 78%', '78% to 87%', '88% or more', vA],
    ['Courses overdue, of all', n.given ? `${number(n.late)} of ${number(n.given)} (${pct(n.late / n.given)})` : `— ${none}`, '10% or more', 'Under 10%', 'None', vLateA],
    ['Certificates given', b === null ? `— ${noB}` : { v: b, fmt: '0%' }, 'Under 78%', '78% to 87%', '88% or more', vB],
    ['Exams passed', c === null ? `— ${noC}` : { v: c, fmt: '0%' }, 'Under 78%', '78% to 87%', '88% or more', vC],
    ['Certificates overdue, of all', n.checks ? `${number(n.lateB)} of ${number(n.checks)} (${pct(n.lateB / n.checks)})` : `— ${noB}`, '10% or more', 'Under 10%', 'None', vLateB],
  ];
  const verdict = RANK[Math.max(...oversight.map((r) => RANK.indexOf(r[5])))];
  const toned = (v, tone) => ({ ...(v && typeof v === 'object' ? v : { v }), ...(tone !== 'none' && { tone, bold: true }) });

  const chase = new Map();
  for (const i of items) { const lateB = i.checks.filter((x) => x.late > 0).length; if (!i.late && !lateB) continue; const k = String(i.e.student); const p = chase.get(k) ?? { name: d.students.get(k) || 'Deleted member', group: groupName(groupKey(i)), a: 0, b: 0, oldest: 0 }; p.a += i.late ? 1 : 0; p.b += lateB; p.oldest = Math.max(p.oldest, i.late); chase.set(k, p); }
  const people = [...chase.values()].sort((x, y) => y.a - x.a || y.b - x.b || y.oldest - x.oldest || x.name.localeCompare(y.name)).slice(0, 10);
  const maxOf = (k) => Math.max(1, ...people.map((p) => p[k]));
  const bar = (v, max, color) => { const filled = Math.round((v / max) * 10); return { v: `${v}`, rich: [{ text: '█'.repeat(filled), color }, { text: '█'.repeat(10 - filled), color: C.empty }, { text: `  ${v}`, color: !v ? C.sub : color === C.red ? C.redText : C.amberText, bold: v > 0 }] }; };
  const chaseWords = (p) => [p.a && `${plural(p.a, 'course')} overdue`, p.b && `${plural(p.b, 'certificate')} not issued`].filter(Boolean).join(' · ');

  const rated = groups.filter((g) => g.a !== null); const [low, high] = [rated[0], rated.at(-1)]; const late30 = bA[2] + bA[3];
  const points = [
    ['●', a === null ? C.sub : charts.TEXT_TONES[vA], a === null ? `No completion rate yet: ${none}.` : `${vA === 'ok' ? '' : 'Only '}${pct(a)} of enrollments are completed (${number(n.done)} of ${number(n.given)}).${dropText ? ` The biggest drop: ${number(worst.n)} ${missed[worst.at]}.` : ''}`],
    ['●', charts.TEXT_TONES[slate(vLateA)], n.late ? `${plural(n.late, 'enrollment is', 'enrollments are')} overdue${late30 ? `, ${number(late30)} of them by more than 30 days` : ''}.` : 'No course is overdue.'],
    ['●', charts.TEXT_TONES[slate(vB)], b === null ? `No certificate rate yet: ${noB}.` : `${pct(b)} of due certificates are issued: ${number(n.issued)} of ${number(n.due)}.${n.lateB ? ` ${plural(n.lateB, 'certificate is', 'certificates are')} overdue.` : ''}`],
    ['▲', C.greenText, !rated.length ? `No ${groupWord} to compare yet.` : rated.length === 1 ? `Only one ${groupWord} has enrollments: ${high.name}, ${pct(high.a)} completed.` : `Best ${groupWord}: ${high.name}, ${pct(high.a)} completed. ${low.name} is at ${pct(low.a)}.`],
    ['■', C.navy, people.length ? `Chase first: ${people[0].name}, ${chaseWords(people[0])}.` : 'Nobody to chase.'],
  ];
  const typeCols = (from) => perType.map((t, i) => note(capital(t.type), from + i, from + i, `Certificates of the type ${t.type}.`));
  const nowRow = (label, k, isBad) => [label, ...perType.map((t) => (isBad ? bad(t[k]) : t[k]))];
  const sumRow = (label, k) => [label, ...perType.map((t) => t[k]), { v: perType.reduce((s, t) => s + t[k], 0), bold: true }];
  const G = 'The '; const gcol = (label, from, text) => note(label, from, from, text);
  const tables = [
    glance(tiles), keyPoints(points),
    { title: 'Chase first', columns: [note('Student', 1, 1, 'Who has the most overdue work. A deleted student keeps their name.'), note(capital(groupWord), 2, 2, `${G}${groupWord} the student belongs to.`), note('Courses overdue', 3, 4, `Courses not finished ${OVERDUE_DAYS} days after enrolling.`), note('Certificates overdue', 5, 6, `Certificates missing ${CERT_DAYS} days after the course was finished.`), note('What to chase', 7, 8, 'The same in words.')], rows: people.length ? people.map((p) => [p.name, p.group, bar(p.a, maxOf('a'), C.red), bar(p.b, maxOf('b'), C.amber), chaseWords(p)]) : [[{ v: 'Nobody to chase: nothing is overdue.', merge: 8 }]] },
    { title: 'Oversight', columns: [note('Check', 1, 1, 'What is judged.'), note(byPartner ? 'All partners' : 'This partner', 2, 2, 'The value for everyone this report covers.'), note('Needs attention', 3, 3, 'When the result is red.'), note('Watch', 4, 4, 'When the result is amber.'), note('On track', 5, 5, 'When the result is green.'), note('Result', 6, 6, 'The verdict for this value.')], rows: [...oversight.map((r) => [r[0], toned(r[1], r[5]), r[2], r[3], r[4], toned(VERDICT[r[5]], r[5])]), [{ v: 'Oversight: the worst of the 5', bold: true }, '', '', '', '', toned(VERDICT[verdict], verdict)]] },
    { title: 'Courses', columns: [note('Measure', 1, 1, 'What is counted.'), note('Enrollments', 2, 2, 'Paid enrollments made before the end of the dates.')], rows: [['Enrolled', n.given], ['Started', n.started], ['Completed', n.done], ['Not started', n.given - n.started], ['Overdue', bad(n.late)], ['Completed rate', rateCell(a)], ['Enrolled in this period', items.filter((i) => inP(i.e.createdAt)).length], ['Completed in this period', items.filter((i) => i.done && inP(i.e.completedAt)).length], ['Completed, no certificate yet', items.filter((i) => i.done && i.checks.some((x) => x.state === 'waiting')).length]] },
    { title: 'Status now by certificate type', columns: [note('Measure', 1, 1, 'What is counted.'), ...typeCols(2)], rows: [nowRow('Bought or granted', 'all'), nowRow('Issued and valid', 'issued'), nowRow('Course done, not issued', 'waiting'), nowRow('Course not finished', 'notDue'), nowRow('Revoked', 'revoked', true), nowRow('Overdue', 'late', true), ['Certificates given', ...perType.map((t) => rateCell(ratio(t.issued, t.issued + t.revoked + t.waiting)))]] },
    { title: `In this period: ${ctx.period.label}`, columns: [note('Measure', 1, 1, 'What happened in the dates.'), ...typeCols(2), note('Total', 5, 5, 'All types added up.')], rows: [sumRow('Certificates issued', 'issuedNow'), sumRow('Issued in the period before', 'issuedBefore'), sumRow('Newly bought or granted', 'openedNow')] },
    { title: `By ${groupWord}`, columns: [gcol(capital(groupWord), 1, `One row per ${groupWord}.`), gcol('Students', 2, 'Different students enrolled.'), gcol('Enrolled', 3, 'Paid enrollments.'), gcol('Started', 4, 'Any progress or attendance.'), gcol('Completed', 5, 'Courses finished.'), gcol('Completed rate', 6, 'Completed divided by enrolled.'), gcol('Overdue courses', 7, `Not finished after ${OVERDUE_DAYS} days.`), gcol('Certificates due', 8, 'Issued, revoked, or missing after the course was done.'), gcol('Issued', 9, 'Valid certificates.'), gcol('Certificates given', 10, 'Issued divided by due.'), gcol('Revoked', 11, 'No longer valid.'), gcol('Overdue certificates', 12, `Missing after ${CERT_DAYS} days.`), gcol('New enrollments', 13, 'Enrolled in the dates.'), gcol('Completions', 14, 'Finished in the dates.'), gcol('Certificates', 15, 'Issued in the dates.')], rows: groups.length ? groups.slice(0, 200).map((g) => [g.name, g.people, g.given, g.started, g.done, rateCell(g.a), bad(g.late), g.due, g.issued, rateCell(g.b), bad(g.revoked), bad(g.lateB), g.givenNow, g.doneNow, g.issuedNow]) : [[{ v: `Nothing to show by ${groupWord} yet: ${none}.`, merge: 15 }]] },
    aboutTable(ctx, meta),
    notesTable([
      ['Courses', 'A course given to a student: an enrollment that is paid for or was granted by staff. Orders still waiting for payment and cancelled enrollments are not counted here.'],
      ['Started, completed', 'Started: any lesson done or session attended. Completed: every required lesson done, or marked complete by staff.'],
      ['Overdue', `Courses have no due date in this product, so a course is overdue when it is not finished ${OVERDUE_DAYS} days after enrolling, counted from the day after. A certificate is overdue when it is missing ${CERT_DAYS} days after the course was finished.`],
      ['Certificates', 'The check that a course was really earned. Due: issued, revoked, or the course is done and it is still missing. An expert certificate also needs a passed exam.'],
      ['Status now', 'As things stand when the report is made, for enrollments made before the end of the dates. Only the latest progress is kept, so progress is not shown for earlier weeks.'],
      ['In this period, the period', `What happened in ${ctx.period.label}, from midnight to midnight in ${zoneName(ctx.tz)}. The period before is ${ctx.period.versus}.`],
      ['Rates', 'Completed rate = enrollments completed ÷ all paid enrollments. Certificates given = valid certificates ÷ certificates due. Exams passed = students who passed ÷ students who took an exam.'],
      ['Last week', 'The tiles compare with seven days before the dates ended.'],
      ['The charts', 'By status, step by step, by group with the lowest first, the last eight weeks, how many days late, and by certificate type. Every figure is also in a table on this sheet.'],
      ['Oversight', 'Rates: under 78% needs attention, under 88% watch, 88% or more on track. Overdue shares: 10% or more needs attention, any is watch, none is on track. The badge is the worst of the five.'],
      ['Colours', 'Red needs attention, amber watch, green on track, navy and gold only tell two things apart.'], ['"—"', 'Nothing to divide yet, or no access. It is not zero.'],
      ...tiles.map((t) => [`Tile: ${t.label}`, `${t.counts}. ${t.formula}.`]),
      ['Certificate types', 'Attendance: enough sessions attended. Completion: course finished. Expert: the expert exam passed. The course\'s own rules decide; nobody sets them by hand here. They appear in the charts, the tables and the certificates sheet.'],
      ...(d.capped ? [['Size', `Only the latest ${number(CAP)} records of a kind were read, so older ones are not counted.`]] : []),
    ]),
  ];
  return { ...head(ctx, meta), badge: { text: `Oversight: ${VERDICT[verdict]}`, tone: verdict }, tiles, pictures, tables, standing: { caption: 'Where the courses stand', parts: [{ label: 'Done', n: n.done, tone: 'ok' }, { label: 'In progress', n: n.started - n.done, tone: 'warn' }, { label: 'Not started', n: n.given - n.started, tone: 'grey' }], alert: n.late ? `${number(n.late)} overdue` : null }, funnel: n.given ? { caption: 'From enrolled to certified', steps, drop: dropText ? `${dropText}.` : null } : null };
}

// ---- a report about chosen partners ----
export async function loadPartnerFacts(ctx, people) {
  const { scope, period, caller } = ctx; const money = Boolean(caller.partner) || can(caller.user, 'payments.view');
  const [paid, open, certs] = await Promise.all([
    money ? Payment.find({ $and: [ownRecords(scope), { currency: 'INR', status: { $in: PAID_STATUSES }, paidAt: { $gte: period.from, $lt: period.to } }] }).select('partner amount refundedAmount').lean() : [],
    money ? Payment.find({ $and: [ownRecords(scope), { currency: 'INR', status: { $in: OPEN_STATUSES }, createdAt: { $lt: period.to } }] }).select('partner amount createdAt').lean() : [],
    Boolean(caller.partner) || can(caller.user, 'certificates.view') ? Certificate.find({ $and: [ownRows(scope), { issueDate: { $gte: period.from, $lt: period.to } }] }).select('partner').lean() : null,
  ]);
  const rows = scope.docs.map((d) => {
    const id = String(d._id); const mine = people.filter((p) => p.partners.has(id)); const of = (list) => list.filter((x) => String(x.partner) === id);
    const live = mine.filter((p) => !p.left);
    return { id, name: d.organizationName, who: scope.picks.has(id) ? `${plural(mine.length, 'picked person', 'picked people')}` : 'All people', people: live.length, active: live.filter((p) => p.status === 'Active').length, quiet: live.filter((p) => p.status === 'Quiet').length, joined: mine.filter((p) => p.joined >= period.from && p.joined < period.to).length, left: mine.filter((p) => p.leftAt >= period.from && p.leftAt < period.to).length, gone: mine.length - live.length, certificates: certs && of(certs).length, revenue: money ? of(paid).reduce((s, p) => s + p.amount - p.refundedAmount, 0) : null, due: money ? of(open).reduce((s, p) => s + p.amount, 0) : null, orders: money ? of(open).length : null };
  });
  return { rows, money, open };
}
export const PARTNER_COLUMNS = (money) => [['name', 'Partner', 'text', 'The chosen partner.', 34], ['who', 'Who is counted', 'text', 'Everyone, or only the people picked for this report.', 20], ['people', 'People', 'number', 'Students with an account now.'], ['active', 'Active', 'number', 'Signed in or took an exam in the last 30 days of the dates.'], ['rate', 'Activity', 'percent', 'Active divided by people.'], ['joined', 'New', 'number', 'First enrolled by this partner in the dates.'], ['left', 'Left', 'number', 'Accounts deleted in the dates.'], ['quiet', 'Gone quiet', 'number', 'Has an account, no activity in 30 days.'], ['certificates', 'Certificates', 'number', 'Issued in the dates.'], ...(money ? [['revenue', 'Paid (₹)', 'money', 'Rupee orders paid in the dates, less refunds. Always the whole partner.'], ['due', 'Waiting (₹)', 'money', 'Unpaid rupee orders. Always the whole partner.'], ['orders', 'Unpaid orders', 'number', 'How many orders are waiting.']] : [])];

export function buildPartnerBoard(d, people, ctx, meta) {
  const { rows, money } = d; const live = people.filter((p) => !p.left); const active = live.filter((p) => p.status === 'Active').length; const quiet = live.length - active; const gone = people.length - live.length;
  const inP = (at, p) => at && at >= p.from && at < p.to; const count = (k, p) => people.filter((x) => inP(x[k], p)).length;
  const joined = count('joined', ctx.period); const joined0 = count('joined', ctx.period.previous); const left = count('leftAt', ctx.period); const left0 = count('leftAt', ctx.period.previous);
  const sum = (k) => rows.reduce((s, r) => s + (r[k] ?? 0), 0); const sees = rows.some((r) => r.certificates !== null);
  const rate = ratio(active, live.length); const verdict = rateVerdict(rate); const courses = new Map(); for (const p of live) for (const c of p.courses) courses.set(c, (courses.get(c) ?? 0) + 1);
  const oldest = d.open.length ? Math.floor((ctx.period.to - Math.min(...d.open.map((o) => o.createdAt))) / DAY) : 0;
  const tiles = [
    { label: 'Partners', figure: number(rows.length), value: rows.length, line1: 'in this report', line2: ctx.scope.missing ? `${plural(ctx.scope.missing, 'partner')} no longer exists` : `${plural(people.length, 'person', 'people')} in all`, tone: 'slate', counts: 'Partners chosen for this report that still exist', formula: `Partners = partners chosen (${number(rows.length + ctx.scope.missing)}) − partners deleted since (${number(ctx.scope.missing)}) = ${number(rows.length)}` },
    { label: 'Active people', figure: pct(rate), value: rate ?? '—', fmt: rate === null ? undefined : '0%', line1: live.length ? `${number(active)} of ${number(live.length)} people` : 'nobody enrolled yet', line2: 'No comparison for this report', tone: slate(verdict), counts: 'People who signed in or took an exam in the last 30 days', formula: rateLine('Active people', ['people active in the last 30 days', active], ['people with an account', live.length]) },
    { label: 'New people', figure: number(joined), value: joined, line1: 'first enrolled in the dates', line2: `${number(joined0)} in the period before`, tone: 'slate', counts: 'People enrolled for the first time in the dates', formula: sumLine('New people', [['people first enrolled in the dates', joined]]) },
    { label: 'People left', figure: number(left), value: left, line1: 'accounts deleted', line2: `${number(left0)} in the period before`, tone: left ? 'watch' : 'slate', counts: 'People whose account was deleted in the dates', formula: rateLine('Share who left', ['people who left', left], ['people now and people who left', live.length + left]) },
    money ? { label: 'Paid', figure: rupees(sum('revenue')), value: sum('revenue') / 100, fmt: '[$₹-4009]#,##0', line1: 'on orders, less refunds', line2: 'Whole partner, not only the people', tone: 'slate', counts: 'Rupee orders paid in the dates, less refunds', formula: sumLine('Paid', rows.map((r) => [r.name, r.revenue]), rupees) }
      : { label: 'Certificates', figure: sees ? number(sum('certificates')) : '—', value: sees ? sum('certificates') : '—', line1: sees ? 'issued in the dates' : 'no access to certificates', line2: 'For the chosen people', tone: 'slate', counts: 'Certificates issued to them in the dates', formula: sumLine('Certificates', rows.map((r) => [r.name, r.certificates ?? 0])) },
    money ? { label: 'Payments waiting', figure: number(sum('orders')), value: sum('orders'), line1: `${rupees(sum('due'))} not paid yet`, line2: oldest ? `Oldest: ${plural(oldest, 'day')}` : 'Nothing is waiting', warn: oldest > 30, tone: sum('orders') ? 'watch' : 'ok', counts: 'Orders not paid yet', formula: sumLine('Payments waiting', rows.map((r) => [r.name, r.orders])) }
      : { label: 'Gone quiet', figure: number(quiet), value: quiet, line1: 'no activity in 30 days', line2: `of ${plural(live.length, 'person', 'people')}`, tone: quiet ? 'watch' : 'ok', counts: 'People with an account and no activity', formula: `Gone quiet = people with an account (${number(live.length)}) − active people (${number(active)}) = ${number(quiet)}` },
  ];
  const listed = rows.slice(0, 6); const more = rows.length > 6 ? `First 6 of ${rows.length}` : 'Every chosen partner'; const bars = (list) => list.slice(0, 6);
  const parts = [{ label: 'Active', n: active, color: C.green }, { label: 'Gone quiet', n: quiet, color: C.gold }, { label: 'Left', n: gone, color: C.light }];
  const courseRows = bars([...courses].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])));
  const end = ctx.period.to; const weeks = Array.from({ length: 8 }, (_, i) => { const p = { from: new Date(end - (8 - i) * 7 * DAY), to: new Date(end - (7 - i) * 7 * DAY) }; return { label: dateLabel(new Date(p.from.getTime() + DAY / 2), ctx.tz).replace(/ \d+$/, ''), bars: [count('joined', p), count('leftAt', p)], lines: [] }; });
  const ages = bucket(d.open.map((o) => Math.max(1, Math.floor((end - o.createdAt) / DAY))));
  const pictures = [
    live.length && { key: 'activity', title: 'Activity by partner', svg: charts.groupBars({ title: 'Activity by partner', sub: `${more}: share of people active in 30 days`, rows: listed.map((r) => ({ label: r.name, a: ratio(r.active, r.people), right: r.people })), a: 'Active people', noA: 'nobody yet', rightLabel: 'People', none: '' }).replaceAll(`font-weight="700" fill="${C.red}"`, `font-weight="700" fill="${C.navy}"`), cells: [['Partner', 'Activity', 'People'], ...listed.map((r) => [r.name, rateCell(ratio(r.active, r.people)), r.people])] },
    people.length && { key: 'people', title: 'Where the people stand', svg: charts.donut({ title: 'Where the people stand', sub: plural(people.length, 'person', 'people'), parts, centre: pct(rate), word: 'active' }), cells: [['Status', 'People'], ...parts.map((p) => [p.label, p.n])] },
    weeks.some((w) => w.bars.some(Boolean)) && { key: 'moves', title: 'Joined and left', svg: charts.weekly({ title: 'Joined and left', sub: 'Each of the last 8 weeks of the dates', weeks, bars: ['Joined', 'Left'], colors: [C.green, C.red] }), cells: [['Week from', 'Joined', 'Left'], ...weeks.map((w) => [w.label, ...w.bars])] },
    money && sum('revenue') > 0 ? { key: 'revenue', title: 'Paid by partner', svg: charts.amountBars({ title: 'Paid by partner', sub: 'Orders paid in the dates, less refunds', rows: bars([...rows].sort((x, y) => y.revenue - x.revenue)).map((r) => ({ label: r.name, n: r.revenue, show: rupees(r.revenue) })) }), cells: [['Partner', 'Paid (₹)'], ...rows.map((r) => [r.name, r.revenue / 100])] }
      : quiet > 0 && { key: 'quiet', title: 'Gone quiet by partner', svg: charts.amountBars({ title: 'Gone quiet by partner', sub: 'People with an account and no activity in 30 days', rows: bars([...rows].sort((x, y) => y.quiet - x.quiet)).map((r) => ({ label: r.name, n: r.quiet, show: number(r.quiet), color: C.gold })) }), cells: [['Partner', 'Gone quiet'], ...rows.map((r) => [r.name, r.quiet])] },
    courseRows.length && { key: 'courses', title: 'Courses they take', svg: charts.amountBars({ title: 'Courses they take', sub: courses.size > 6 ? `The 6 most taken of ${courses.size}, by people` : 'By number of people', rows: courseRows.map(([label, k]) => ({ label, n: k, show: number(k), color: C.steps[2] })) }), cells: [['Course', 'People'], ...courseRows] },
    d.open.length && { key: 'waiting', title: 'Payments waiting', svg: charts.buckets({ title: 'Payments waiting', sub: 'Unpaid orders by how long ago they were made', rows: BUCKETS.map(([label], i) => ({ label, bars: [ages[i]] })), series: ['Unpaid orders'] }), cells: [['Waiting for', 'Orders'], ...BUCKETS.map(([label], i) => [label, ages[i]])] },
  ].filter(Boolean);
  const best = [...rows].filter((r) => r.people).sort((x, y) => y.active / y.people - x.active / x.people); const topPaid = [...rows].sort((x, y) => (y.revenue ?? 0) - (x.revenue ?? 0))[0];
  const points = [
    ['●', charts.TEXT_TONES[slate(verdict)], rate === null ? 'Nobody is enrolled for these partners yet.' : `${pct(rate)} of people were active in the last 30 days (${number(active)} of ${number(live.length)}).`],
    ['●', C.navy, `${plural(joined, 'person', 'people')} joined and ${number(left)} left in these dates.`],
    ['●', quiet ? C.amberText : C.greenText, quiet ? `${plural(quiet, 'person has', 'people have')} gone quiet: an account, but no activity in 30 days.` : 'Nobody has gone quiet.'],
    ['▲', C.greenText, best.length > 1 ? `Most active: ${best[0].name}, ${pct(best[0].active / best[0].people)}. ${best.at(-1).name} is at ${pct(best.at(-1).active / best.at(-1).people)}.` : best.length ? `${best[0].name}: ${pct(best[0].active / best[0].people)} active.` : 'No partner to compare yet.'],
    ['■', C.navy, money ? (topPaid?.revenue ? `Top partner by payments: ${topPaid.name}, ${rupees(topPaid.revenue)}.` : 'No order was paid in these dates.') : `${plural(sum('certificates'), 'certificate')} issued in these dates.`],
  ];
  const cols = PARTNER_COLUMNS(money);
  const cell = (r, k, t) => (k === 'rate' ? rateCell(ratio(r.active, r.people)) : t === 'money' ? { v: r[k] / 100, fmt: '[$₹-4009]#,##0' } : r[k] ?? '—');
  const tables = [glance(tiles), keyPoints(points), { title: 'By partner', columns: cols.map(([, label, , text], i) => note(label, i + 1, i + 1, text)), rows: rows.map((r) => cols.map(([k, , t]) => cell(r, k, t))) }, aboutTable(ctx, meta), notesTable([
    ['People', 'Students these partners enrolled. Someone enrolled by two of them is one person in the totals, and is counted in each partner\'s own row.'], ['Active', 'Signed in, or started an exam, in the 30 days before the dates ended.'], ['Gone quiet', 'Has an account, with no activity in those 30 days.'], ['Left', 'The account was deleted. The person stays in the report under their name.'],
    ['Comparisons', 'New and left compare with the period before. Active people have no comparison, because activity is not kept per week.'], ...(money ? [['Payments', 'Orders belong to the partner, so they always cover the whole partner, even where only some people were picked. Only rupee orders are added up.']] : []), ['"—"', 'Not known, or nothing to divide. It is not zero.'], ...tiles.map((t) => [`Tile: ${t.label}`, `${t.counts}. ${t.formula}.`]),
  ])];
  return { ...head(ctx, meta), title: `${meta.workspace} — ${meta.name}`, badge: null, tiles, pictures, tables, standing: people.length ? { caption: 'Where the people stand', parts: [{ label: 'Active', n: active, tone: 'ok' }, { label: 'Gone quiet', n: quiet, tone: 'warn' }, { label: 'Left', n: gone, tone: 'grey' }], alert: null } : null, funnel: null };
}
