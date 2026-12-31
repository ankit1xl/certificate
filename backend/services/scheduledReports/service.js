/* featureos:scheduled-reports-module@1.0.8 */
import Enrollment from '../../models/Enrollment.js';
import Partner from '../../models/Partner.js';
import ReportSend from '../../models/ReportSend.js';
import ScheduledReport from '../../models/ScheduledReport.js';
import Student from '../../models/Student.js';
import User from '../../models/User.js';
import { can } from '../../middleware/roleMiddleware.js';
import AppError, { isDuplicateKey, notFound } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { background } from '../../utils/background.js';
import { ROLES } from '../../utils/constants.js';
import { contains, paginate } from '../../utils/query.js';
import { LIMITS } from '../../validators/scheduledReport.js';
import { mailServer } from '../emailService.js';
import { readFile } from '../storageService.js';
import { buildEmail } from './email.js';
import { admit, adoptOldStops, askWaiting, CAPS, CONFIRM_DAYS, mailCap, mailsLeft, scopeOf, standings, tooMany } from './consent.js';
import { aboutOf, capLogins, LINK_DAYS, summaryOf } from './links.js';
import { countLogins, loginAvailability, loginSentence, loginWindow, MAX_LOGIN_ROWS, PRODUCT, reportPeople } from './logins.js';
import { buildModel } from './model.js';
import { buildPdf } from './pdf.js';
import { buildSubject, CADENCE, nextRuns, periodFor, PROJECT_TZ, scheduleSentence, shortMonthNote } from './schedule.js';
import { boardNeeds, makeScope, mayChoosePartners, mayListPeople, NO_OWNER, ownerCaller, sectionBlock } from './scope.js';
import { EXCLUDED, GROUPS, SECTIONS, SHEETS } from './sections.js';
import { runReport, sendTest } from './send.js';
import { mailProblem, plainReason } from './words.js';
import { composeWorkbook, viewWorkbook } from './workbook.js';

const LOGIN_ROWS_SHOWN = 500;
const str = String;
const invalid = (details) => new AppError(422, Object.values(details)[0], { code: 'VALIDATION', details });
const readOnlyError = (why) => new AppError(403, why, { code: 'READ_ONLY' });
const isSuper = (caller) => caller.user.role === ROLES.SUPER_ADMIN;
const defs = [...SECTIONS, ...SHEETS];

/** Which reports and sends exist for this caller. Staff never see a partner's, except a super admin. */
const mine = (caller) => (caller.partner ? { partner: caller.partner._id } : isSuper(caller) ? {} : { partner: null });

/** Why this caller may look but not touch, or null. */
function lockOf(row, caller, needs) {
  if (caller.partner) return null;
  if (row.partner) return 'This report belongs to a partner, so only they can change it.';
  const parts = row.sections ?? []; const hidden = parts.some((k) => { const d = defs.find((x) => x.key === k); return d && sectionBlock(d, caller); }) || ((row.loginHistory || parts.includes('login-history')) && !mayListPeople(caller)) || (row.about?.mode === 'chosen' && !mayChoosePartners(caller));
  return hidden || needs.some((p) => !can(caller.user, p)) ? 'This report holds information you do not have access to, so you cannot open or change it.' : null;
}
async function shape(rows, caller) {
  const [owners, partners, lasts, standing] = await Promise.all([
    User.find({ _id: { $in: rows.map((r) => r.owner) }, isActive: true, deletedAt: null }).select('name role permissions').lean(),
    Partner.find({ _id: { $in: rows.flatMap((r) => [...r.about.partners, ...(r.partner ? [r.partner] : [])]) } }).select('organizationName').lean(), ReportSend.find({ _id: { $in: rows.map((r) => r.lastSend).filter(Boolean) } }).lean(), standings(rows),
  ]);
  const by = (list) => new Map(list.map((d) => [str(d._id), d])); const [users, places, sent] = [by(owners), by(partners), by(lasts)];
  return rows.map((r) => {
    const owner = users.get(str(r.owner)); const lock = lockOf(r, caller, owner ? boardNeeds({ user: owner }) : []); const last = sent.get(str(r.lastSend));
    const names = r.about.partners.filter((p) => places.has(str(p))).map((p) => ({ _id: p, name: places.get(str(p)).organizationName })); const place = r.partner && places.get(str(r.partner))?.organizationName;
    const nextRunsOf = nextRuns(r.schedule, new Date(), 3); const said = r.recipients.map((email) => ({ email, ...standing(r, email) }));
    return {
      _id: r._id, name: r.name, state: r.state, about: { mode: r.about.mode, partners: caller.partner ? [] : r.about.partners, people: r.about.people }, sections: r.sections, rowLimits: r.rowLimits ?? {}, loginHistory: r.loginHistory ?? null, recipients: r.recipients, schedule: r.schedule, subject: r.subject, note: r.note, formats: r.formats, skipWhenEmpty: r.skipWhenEmpty,
      nextRuns: r.state === 'on' && r.nextRunAt > nextRunsOf[0] ? nextRunsOf.slice(1) : nextRunsOf, stopped: said.filter((p) => p.state === 'stopped').map(({ email, at }) => ({ email, at })), waiting: said.filter((p) => p.state === 'waiting').map(({ email, askedAt, problem }) => ({ email, askedAt, problem })), blockedReason: r.blockedReason ?? (owner ? null : NO_OWNER), scope: r.partner ? 'partner' : 'platform', partnerNames: names, readOnly: Boolean(lock), readOnlyReason: lock, canPreview: !lock || (isSuper(caller) && Boolean(r.partner)),
      coversLine: r.about.mode === 'all' ? (r.partner ? place ?? 'A partner' : 'All partners and direct students') : r.partner ? `${place ?? 'A partner'}: ${r.about.people.length} picked` : names.map((n) => n.name).join(', ') || 'No partner',
      lastSend: last ? { _id: last._id, status: last.status, reason: plainReason(last.reason), createdAt: last.createdAt } : null, createdBy: owner ? { _id: owner._id, name: owner.name } : null, updatedAt: r.updatedAt, createdAt: r.createdAt,
    };
  });
}
async function get(id, caller) {
  const report = await ScheduledReport.findOne({ $and: [{ _id: id }, mine(caller)] }).lean();
  if (!report) throw notFound('Report');
  return { report, view: (await shape([report], caller))[0] };
}
export const read = async (id, caller) => (await get(id, caller)).view;

export async function list(caller, { search, state, page, limit }) {
  const filter = { $and: [mine(caller), ...(state ? [{ state }] : []), ...(search ? [{ $or: [{ name: contains(search) }, { recipients: contains(search) }] }] : [])] };
  const [found, on] = await Promise.all([paginate(ScheduledReport, filter, { page, limit, sort: { createdAt: -1, _id: -1 } }), ScheduledReport.countDocuments({ $and: [mine(caller), { state: 'on' }] })]);
  return { ...found, items: await shape(found.items, caller), on };
}

/** The checks that need the database or the caller's access. Field shapes were checked before. */
async function check(input, caller) {
  const details = {}; const { about } = input; const chosen = about.mode === 'chosen';
  const parts = input.sections.map((k) => defs.find((d) => d.key === k)); const sheets = parts.filter((d) => SHEETS.includes(d)); const real = parts.filter((d) => SECTIONS.includes(d));
  const blocked = parts.find((d) => d && sectionBlock(d, caller)); const wrongMode = real.find((d) => chosen && d.only === 'platform');
  if (parts.includes(undefined)) details.sections = 'One of the chosen parts no longer exists. Choose the parts again.';
  else if (blocked) details.sections = `${blocked.label} cannot be used: ${sectionBlock(blocked, caller)}`;
  else if (wrongMode) details.sections = `${wrongMode.label} covers all partners, so it cannot be in a report about chosen partners.`;
  else if (!chosen && input.loginHistory) details.sections = 'Login history is only for a report about chosen partners or people.';
  else if (!chosen && sheets.length) details.sections = `${sheets.map((d) => d.label).join(' and ')}: only for a report about chosen partners or people.`;
  else if (input.loginHistory && !mayListPeople(caller)) details.sections = 'Login history needs access to partners and students.';
  else if (!real.length && !sheets.length && !input.loginHistory) details.sections = 'Choose at least one part or one extra Excel sheet. A report with nothing in it has nothing to send.';
  else if (!input.formats.xlsx && (sheets.length || input.loginHistory)) details.formats = 'The extra sheets are Excel sheets. Tick Excel.';
  else if (input.formats.pdf && !real.length) details.formats = 'The PDF needs at least one part. Tick a part in step 1, or untick PDF in step 4 to send Excel only.';
  let pickedFor = [];
  if (chosen) {
    if (!caller.partner && !mayChoosePartners(caller)) details['about.partners'] = 'You need access to partners to make a report about chosen partners.';
    const partners = caller.partner ? [caller.partner._id] : about.partners;
    if (!partners.length) details['about.partners'] ??= 'Choose at least one partner, or change the report to cover everyone.';
    if (caller.partner && !about.people.length) details['about.people'] = 'Choose at least one person, or change the report to cover everyone.';
    if (!caller.partner && partners.length && (await Partner.countDocuments({ _id: { $in: partners } })) !== partners.length) details['about.partners'] ??= 'One of the chosen partners no longer exists. Take it off the list.';
    if (about.people.length) {
      const links = await Enrollment.find({ partner: { $in: partners }, student: { $in: about.people } }).select('partner student').lean();
      const known = new Set(links.map((l) => str(l.student)));
      if (about.people.some((p) => !known.has(p))) details['about.people'] = 'One of the chosen people does not belong to a chosen partner. Choose the people again.';
      pickedFor = [...new Set(links.map((l) => str(l.partner)))];
    }
  }
  if (Object.keys(details).length) throw invalid(details);
  return { ...input, about: { ...about, partners: caller.partner ? (chosen ? [caller.partner._id] : []) : about.partners, pickedFor } };
}
const named = (promise) => promise.catch((err) => { if (isDuplicateKey(err)) throw invalid({ name: 'Another report already has this name. Choose a different one.' }); throw err; });
/** Takes the lowest free place. The unique index settles two requests at once: the loser looks again. */
async function createForPartner(partner, fields) {
  for (;;) {
    const rows = await ScheduledReport.find({ partner }).select('slot').lean(); const taken = new Set(rows.map((r) => r.slot));
    // Reports from before places were numbered use one up each.
    const places = CAPS.reports - rows.filter((r) => !r.slot).length;
    const slot = Array.from({ length: Math.max(0, places) }, (_, i) => i + 1).find((n) => !taken.has(n));
    if (!slot) throw new AppError(409, `You already have ${CAPS.reports} reports, which is the most you can have. Delete one you no longer need first.`, { code: 'REPORT_LIMIT' });
    try { return await ScheduledReport.create({ ...fields, partner, slot }); } catch (err) { if (!(isDuplicateKey(err) && err.keyPattern?.slot)) throw err; }
  }
}
const askSoon = (report) => { if (report.partner) background(`Confirmation emails of report ${report._id}`, () => askWaiting(report, { again: true })); };
const plain = (r) => ({ name: r.name, state: r.state, about: r.about, sections: r.sections, recipients: r.recipients, schedule: r.schedule, formats: r.formats, loginHistory: r.loginHistory });

export async function create(input, caller, ctx) {
  const { state = 'on', ...fields } = await check(input, caller);
  const partner = caller.partner?._id ?? null;
  const doc = { ...fields, state, scopeKey: scopeOf(partner), nameKey: fields.name.toLowerCase(), owner: caller.user._id, ownerName: caller.user.name, nextRunAt: nextRuns(fields.schedule, new Date(), 1)[0] };
  if (partner) await admit(partner, fields.recipients);
  const report = await named(partner ? createForPartner(partner, doc) : ScheduledReport.create(doc));
  askSoon(report);
  await audit(ctx, 'report.create', 'ScheduledReport', report._id, { summary: report.name, after: plain(report) });
  return read(report._id, caller);
}
export async function update(id, input, caller, ctx) {
  const { report, view } = await get(id, caller);
  if (view.readOnly) throw readOnlyError(view.readOnlyReason);
  const { state = report.state, ...fields } = await check(input, caller);
  // The report keeps running with its owner's access, unless the owner is gone or could not use what was just chosen.
  const owner = await ownerCaller(report);
  const lacks = owner.blocked || fields.sections.some((k) => sectionBlock(defs.find((d) => d.key === k), owner)) || (fields.loginHistory && !mayListPeople(owner)) || (fields.about.mode === 'chosen' && !mayChoosePartners(owner));
  const moved = JSON.stringify([report.schedule.every, report.schedule.days, report.schedule.dayOfMonth, report.schedule.time, report.schedule.timezone]) !== JSON.stringify([fields.schedule.every, fields.schedule.days, fields.schedule.dayOfMonth, fields.schedule.time, fields.schedule.timezone]);
  if (report.partner) await admit(report.partner, fields.recipients);
  const set = { ...fields, state, nameKey: fields.name.toLowerCase(), ...(lacks && { owner: caller.user._id, ownerName: caller.user.name }), ...((moved || (state === 'on' && report.state === 'off')) && { nextRunAt: nextRuns(fields.schedule, new Date(), 1)[0] }) };
  const saved = await named(ScheduledReport.findOneAndUpdate({ _id: report._id }, { $set: set, ...(lacks && { $unset: { blockedReason: 1 } }) }, { returnDocument: 'after' }).lean());
  if (!saved) throw notFound('Report');
  askSoon(saved);
  await audit(ctx, 'report.update', 'ScheduledReport', id, { summary: saved.name, before: plain(report), after: plain(saved) });
  return read(id, caller);
}
export async function setState(id, state, caller, ctx) {
  const { report, view } = await get(id, caller);
  if (view.readOnly && !(isSuper(caller) && report.partner)) throw readOnlyError(view.readOnlyReason);
  const set = { state }; let unset;
  if (state === 'on') {
    set.nextRunAt = nextRuns(report.schedule, new Date(), 1)[0]; const owner = await ownerCaller(report);
    if (owner.blocked) {
      if (report.partner && !caller.partner) throw new AppError(409, owner.blocked, { code: 'OWNER_MISSING' });
      Object.assign(set, { owner: caller.user._id, ownerName: caller.user.name });
    }
    unset = { blockedReason: 1 };
  }
  await ScheduledReport.updateOne({ _id: id }, { $set: set, ...(unset && { $unset: unset }) });
  await audit(ctx, `report.turned_${state}`, 'ScheduledReport', id, { summary: report.name, before: { state: report.state }, after: { state } });
  return read(id, caller);
}
export async function remove(id, caller, ctx) {
  const { report, view } = await get(id, caller);
  if (view.readOnly && !(isSuper(caller) && report.partner)) throw readOnlyError(view.readOnlyReason);
  await adoptOldStops([report.scopeKey]); // answers people gave must outlive the report
  await ScheduledReport.deleteOne({ _id: id });
  await audit(ctx, 'report.delete', 'ScheduledReport', id, { summary: report.name, before: plain(report) });
  return { _id: id };
}
export async function sendNowById(id, caller, ctx) {
  const { view } = await get(id, caller);
  if (view.readOnly) throw readOnlyError(view.readOnlyReason);
  if (!(await mailsLeft(caller.partner?._id))) throw tooMany(caller.partner);
  const now = new Date();
  // One click, one email: a second request while the first is running is refused.
  const report = await ScheduledReport.findOneAndUpdate({ _id: id, $or: [{ busyUntil: null }, { busyUntil: { $lt: now } }] }, { $set: { busyUntil: new Date(now.getTime() + 10 * 60_000) } }, { returnDocument: 'after' }).lean();
  if (!report) throw new AppError(409, 'This report is being sent right now. Its result will be in Sent history.', { code: 'BUSY' });
  const work = runReport(report, { kind: 'manual', at: now, ctx }).finally(() => ScheduledReport.updateOne({ _id: id }, { $unset: { busyUntil: 1 } }).catch(() => {}));
  // A slow mail server must not hold the request: after 20 seconds the answer is "sending" and the work goes on.
  let timer; const done = await Promise.race([work, new Promise((r) => { timer = setTimeout(r, 20_000, null); })]); clearTimeout(timer);
  if (!done) background(`Report ${id}`, () => work);
  return sendRow(done ? done.toObject?.() ?? done : await ReportSend.findOne({ report: id, kind: 'manual' }).sort({ createdAt: -1 }).lean(), caller);
}

// ---- before saving ----
const asDraft = (draft, caller) => ({ ...draft, about: { ...draft.about, partners: caller.partner ? [caller.partner._id] : draft.about.partners, pickedFor: [] } });
/** A draft may name anybody, so people who are not at a chosen partner are dropped here, before any number is read. */
async function prepare(draft, caller) {
  if (draft.about.mode === 'chosen' && !mayChoosePartners(caller)) throw invalid({ 'about.partners': 'You need access to partners to make a report about chosen partners.' });
  if (caller.partner && draft.about.mode === 'chosen' && !draft.about.people.length) throw invalid({ 'about.people': 'Choose at least one person, or change the report to cover everyone.' });
  if (!caller.partner && draft.about.mode === 'chosen' && !draft.about.partners.length) throw invalid({ 'about.partners': 'Choose at least one partner, or change the report to cover everyone.' });
  return asDraft(draft, caller);
}
/** A saved report is shown exactly as it is saved, with its owner's access: what the caller may count does not matter, but they must be allowed to see all of it. */
async function savedPreview(id, caller) {
  const { report, view } = await get(id, caller);
  if (!view.canPreview) throw readOnlyError(view.readOnlyReason);
  const owner = await ownerCaller(report);
  if (owner.blocked) throw new AppError(409, owner.blocked, { code: 'OWNER_MISSING' });
  return { report, as: owner };
}
export async function preview({ id, report: draft, kind }, caller) {
  const { report, as } = id ? await savedPreview(id, caller) : { report: await prepare(draft, caller), as: caller };
  const model = await buildModel({ ...report, formats: kind === 'email' ? report.formats : { pdf: true, xlsx: true } }, as, { listLogins: kind === 'xlsx' });
  const sample = `Real numbers for the latest full period: ${model.period.label}. The real email uses the dates it covers.`;
  if (kind === 'pdf') {
    if (!model.sections.length) throw invalid({ sections: 'The PDF needs at least one part. Tick a part in step 1.' });
    const { buffer, pages } = await buildPdf(model, GROUPS);
    return { base64: buffer.toString('base64'), pages, filename: model.fileNames.pdf, sample };
  }
  if (kind === 'xlsx') {
    const workbook = await composeWorkbook(model); const view = capLogins(viewWorkbook(workbook), LOGIN_ROWS_SHOWN); const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return { filename: model.fileNames.xlsx, size: buffer.length, base64: buffer.toString('base64'), ...view, sample };
  }
  const { subject, html, text } = buildEmail(model, GROUPS, { name: null, owner: as.user.name, openUrl: '#', stopUrl: '#', reportsPath: as.partner ? '/partner/scheduled-reports' : undefined });
  return { subject, base: model.base, added: model.added, html, text, sample };
}
export async function test(draft, caller) {
  await check({ ...draft, name: draft.name || 'Report' }, caller);
  const result = await sendTest(await prepare(draft, caller), caller, caller.user.name);
  const { error, ...said } = result;
  return { ...said, ...(error && !caller.partner && { error }), message: { sent: `The test was sent to ${result.to}. Only you got it.`, not_configured: 'Email is not set up on this server, so the test was not sent.', failed: `The test was not sent. ${mailProblem(result.error)}` }[result.status] };
}
export async function schedulePlan({ schedule, name, subject, about }, caller) {
  const runs = nextRuns(schedule, new Date(), 3); const period = periodFor(schedule, runs[0]);
  const only = !caller.partner && about.mode === 'chosen' && about.partners.length === 1 && mayChoosePartners(caller) ? (await Partner.findById(about.partners[0]).select('organizationName').lean())?.organizationName ?? null : null;
  return { nextRuns: runs, ...buildSubject({ subject, name, only, period, madeAt: runs[0], timezone: schedule.timezone }), periodLabel: period.label, nextPeriodLabel: periodFor(schedule, runs[1]).label, sentence: scheduleSentence(schedule), shortMonthNote: shortMonthNote(schedule), cadence: CADENCE[schedule.every] };
}
export async function loginSize(draft, caller) {
  if (!mayListPeople(caller)) throw invalid({ sections: 'Login history needs access to partners and students.' });
  const report = await prepare({ ...draft, about: { ...draft.about, mode: 'chosen' } }, caller); const scope = await makeScope(report, caller); const tz = report.schedule.timezone; const now = new Date();
  const filter = { dates: 'report', results: 'success', extras: [], ...report.loginHistory }; const window = loginWindow(filter, periodFor(report.schedule, now), now, tz);
  const people = await reportPeople(scope); const n = { ok: 0, failed: 0 };
  for (const c of (await countLogins(people, filter, window, tz)).values()) { n.ok += c.ok; n.failed += c.failed; }
  const logins = n.ok + n.failed;
  return { logins, people: people.length, capped: logins > MAX_LOGIN_ROWS, limit: MAX_LOGIN_ROWS, sentence: loginSentence(n, people.length, filter, window), periodLabel: window.label };
}

// ---- choices ----
const LOCKABLE = { money: 'Payments need access to the Payments screen. A super admin can give it to you.', activity: 'Uploads need access to partners, and sign-ins are for super admins only.' };
export async function options(caller) {
  const isPartner = Boolean(caller.partner);
  const section = (d) => ({ key: d.key, label: d.label, description: d.description, chosenDescription: d.chosenDescription ?? d.description, source: d.source, rowIs: d.rowIs, personal: Boolean(d.personal), modes: SHEETS.includes(d) ? ['chosen'] : d.only === 'platform' ? ['all'] : ['all', 'chosen'], ...(d.unavailable && { unavailableReason: d.unavailable }) });
  const groups = GROUPS.map(([key, label]) => ({ key, label, kind: 'parts', all: SECTIONS.filter((d) => d.group === key) })).map(({ all, ...g }) => {
    const sections = all.filter((d) => !sectionBlock(d, caller)).map(section);
    return { ...g, locked: !sections.length, ...(!sections.length && { lockReason: LOCKABLE[g.key] }), sections };
  }).filter((g) => g.sections.length || (!isPartner && LOCKABLE[g.key]));
  const chosenAllowed = mayChoosePartners(caller); const sheets = chosenAllowed ? SHEETS.filter((d) => !sectionBlock(d, caller) && (d.key !== 'by-person' || mayListPeople(caller))).map(section) : [];
  if (sheets.length) groups.push({ key: 'sheets', label: 'Extra Excel sheets', kind: 'sheets', locked: false, sections: sheets });
  const allowed = new Set(groups.flatMap((g) => g.sections.map((s) => s.key)));
  const point = (key, label, description, preset) => ({ key, label, description, preset: { ...preset, sections: preset.sections.filter((s) => allowed.has(s)) } });
  const startingPoints = [
    { key: 'custom', label: 'Start from scratch', description: 'Choose every part yourself.', preset: {} },
    point('learning', 'Weekly learning report', 'New students, enrollments, exam results and certificates, every Monday.', { name: 'Weekly learning report', sections: ['students', 'enrollments', 'exams', 'certificates'] }),
    point('money', 'Monthly payments report', 'Money received and money still waiting, on the first of each month.', { name: 'Monthly payments report', sections: ['payments', 'payments-due'], schedule: { every: 'monthly', dayOfMonth: 1 } }),
    ...(isPartner ? [] : [point('partners', 'Weekly partner report', 'How every partner is doing, with new leads, every Monday.', { name: 'Weekly partner report', sections: ['partners', 'leads', 'uploads'] })]),
    ...(chosenAllowed && !isPartner ? [point('chosen', 'Report about chosen partners', 'Their people, certificates and payments, with one row for each partner.', { name: 'Weekly partner summary', about: { mode: 'chosen' }, sections: ['enrollments', 'certificates', 'payments', 'by-partner', 'by-person'] })] : []),
  ].filter((p) => p.key === 'custom' || p.preset.sections.length);
  const mail = mailServer(); const canUse = mayListPeople(caller);
  const login = canUse ? await loginAvailability(caller, caller.partner ? await makeScope({ about: { mode: 'all' } }, caller) : null) : { products: [], results: {}, extras: [], placeNote: '' };
  return {
    scopeWord: 'partner', scopeWordPlural: 'partners', usesPartners: !isPartner && chosenAllowed,
    modes: { all: { label: isPartner ? 'All my students' : 'Everyone', description: isPartner ? 'Every student you enrolled, now and later.' : 'All partners and direct students, now and later.' }, ...(chosenAllowed && { chosen: { label: isPartner ? 'Only some students' : 'Chosen partners', description: isPartner ? 'Only the students you pick.' : 'Only the partners you pick, with all or some of their people.' } }) },
    groups, startingPoints, login: { canUse, ...(!canUse && { reason: 'Login history needs access to partners and students.' }), ...login },
    mail: { configured: mail.configured, from: mail.from, status: mail.configured ? 'Emails go out through your own mail server.' : 'Email is not set up on this server. Reports are made and kept, but nothing is delivered.', missing: isSuper(caller) ? mail.missing : [] },
    me: { email: caller.user.email, name: caller.user.name }, timezone: PROJECT_TZ, confirm: isPartner ? { days: CONFIRM_DAYS, newAddresses: CAPS.newAddresses } : null, limits: { ...LIMITS, ...(isPartner && { reports: CAPS.reports }), emailsPerDay: mailCap(caller.partner), loginRows: MAX_LOGIN_ROWS, linkDays: LINK_DAYS }, excluded: EXCLUDED, products: [PRODUCT],
  };
}
export async function partners(caller, { search }) {
  if (caller.partner || !mayChoosePartners(caller)) throw new AppError(403, 'You need access to partners to choose them.', { code: 'FORBIDDEN' });
  const rows = await Partner.find(search ? { organizationName: contains(search) } : {}).select('organizationName status').sort({ organizationName: 1 }).limit(100).lean();
  const counts = await Enrollment.aggregate([{ $match: { partner: { $in: rows.map((r) => r._id) } } }, { $group: { _id: { p: '$partner', s: '$student' } } }, { $group: { _id: '$_id.p', n: { $sum: 1 } } }]);
  const n = new Map(counts.map((c) => [str(c._id), c.n]));
  return rows.map((r) => ({ _id: r._id, name: r.organizationName, status: r.status, people: n.get(str(r._id)) ?? 0 }));
}
export async function people(caller, { partner, search, left }) {
  if (!mayListPeople(caller)) throw new AppError(403, 'You need access to partners and students to choose people.', { code: 'FORBIDDEN' });
  const where = caller.partner ? { partner: caller.partner._id } : partner ? { partner: Enrollment.schema.path('partner').cast(partner) } : { partner: { $ne: null } };
  const links = await Enrollment.aggregate([{ $match: where }, { $group: { _id: '$student', partner: { $first: '$partner' } } }]);
  const by = new Map(links.map((l) => [str(l._id), l.partner]));
  const rows = await Student.find({ $and: [{ _id: { $in: links.map((l) => l._id) } }, ...(left ? [] : [{ deletedAt: null }]), ...(search ? [{ $or: [{ name: contains(search) }, { email: contains(search) }] }] : [])] }).select('name email deletedAt').sort({ name: 1, _id: 1 }).limit(LIMITS.people).lean();
  const places = new Map((await Partner.find({ _id: { $in: [...new Set(rows.map((r) => str(by.get(str(r._id)))))] } }).select('organizationName').lean()).map((p) => [str(p._id), p.organizationName]));
  return rows.map((r) => { const p = by.get(str(r._id)); return { _id: r._id, name: r.name || 'Deleted member', email: r.email, partner: p, partnerName: places.get(str(p)) ?? 'Deleted partner', left: Boolean(r.deletedAt), leftAt: r.deletedAt ?? null }; });
}

// ---- history ----
const count = (rows, ...s) => rows.filter((r) => s.includes(r.status)).length;
function sendRow(s, caller) {
  const hidden = lockOf({ ...s, partner: null }, caller, s.needs ?? []); const file = (k) => (!hidden && s.files?.[k]?.key ? { name: s.files[k].name, size: s.files[k].size } : null);
  return {
    _id: s._id, report: s.report, reportName: s.reportName, subject: s.subject, kind: s.kind, status: s.status, reason: plainReason(s.reason), late: s.late, periodLabel: s.period?.label ?? '', createdAt: s.createdAt, finishedAt: s.finishedAt ?? null,
    counts: { sent: count(s.recipients, 'sent'), failed: count(s.recipients, 'failed', 'not_configured'), skipped: count(s.recipients, 'stopped'), waiting: count(s.recipients, 'waiting') },
    // The mail server's own words can name the account and the server behind it, so only staff see them.
    recipients: s.recipients.map(({ email, status, problem, error, at }) => ({ email, status, problem: problem ?? mailProblem(error), error: !caller.partner && error && error !== mailProblem(error) ? error : null, at: at ?? null })),
    filesRemoved: Boolean(s.filesRemovedAt && (s.files?.pdf?.name || s.files?.xlsx?.name)), files: { pdf: file('pdf'), xlsx: file('xlsx') }, hiddenReason: hidden,
  };
}
export async function sends(caller, { search, status, report, page, limit }) {
  const filter = { $and: [mine(caller), ...(status ? [{ status }] : []), ...(report ? [{ report }] : []), ...(search ? [{ $or: [{ reportName: contains(search) }, { subject: contains(search) }, { 'recipients.email': contains(search) }] }] : [])] };
  const found = await paginate(ReportSend, filter, { page, limit, sort: { createdAt: -1, _id: -1 } });
  return { ...found, items: found.items.map((s) => sendRow(s, caller)) };
}
async function getSend(id, caller) {
  const send = await ReportSend.findOne({ $and: [{ _id: id }, mine(caller)] }).select('+snapshot').lean();
  if (!send) throw notFound('Sent report');
  return { send, row: sendRow(send, caller) };
}
export async function sendDetail(id, caller) {
  const { send, row } = await getSend(id, caller); const model = !row.hiddenReason && send.snapshot;
  return { ...row, summary: model ? summaryOf(model) : null, about: model ? aboutOf(model) : [] };
}
export async function sendFile(id, kind, caller) {
  const { send, row } = await getSend(id, caller);
  if (row.hiddenReason) throw readOnlyError(row.hiddenReason);
  if (send.filesRemovedAt && send.files?.[kind]?.name) throw new AppError(410, `This file is no longer kept. Files are deleted ${LINK_DAYS} days after sending.`, { code: 'FILE_REMOVED' });
  const file = send.files?.[kind]; const buffer = file?.key && await readFile(file.key);
  if (!buffer) throw new AppError(404, 'This file was not made or is no longer stored.', { code: 'NOT_FOUND' });
  return { buffer, filename: file.name };
}
