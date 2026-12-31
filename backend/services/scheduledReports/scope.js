/* featureos:scheduled-reports-module@1.0.8 */
// Who a report covers and who may see what. Every query in this module takes its filter from here.
import Enrollment from '../../models/Enrollment.js';
import Partner from '../../models/Partner.js';
import Setting from '../../models/Setting.js';
import Student from '../../models/Student.js';
import User from '../../models/User.js';
import { can } from '../../middleware/roleMiddleware.js';
import { ROLES } from '../../utils/constants.js';
import { joined, plural } from './words.js';

const str = String;
/** Records with a partner and a student: enrollments, certificates. */
export function ownRows(scope, prefix = '') {
  if (!scope.partners) return {};
  const open = scope.partners.filter((p) => !scope.picks.has(str(p)));
  const any = [...(open.length ? [{ [`${prefix}partner`]: { $in: open } }] : []), ...scope.partners.filter((p) => scope.picks.has(str(p))).map((p) => ({ [`${prefix}partner`]: p, [`${prefix}student`]: { $in: scope.picks.get(str(p)) } }))];
  return any.length === 1 ? any[0] : any.length ? { $or: any } : { [`${prefix}partner`]: { $in: [] } };
}
/** Records that belong to a partner as a whole: orders and uploaded files. */
export const ownRecords = (scope) => (scope.partners ? { partner: { $in: scope.partners } } : {});

export async function makeScope(report, caller) {
  const own = caller.partner?._id ?? null;
  const chosen = report.about?.mode === 'chosen';
  const wanted = own ? [own] : chosen ? report.about.partners : null;
  const docs = wanted ? await Partner.find({ _id: { $in: wanted } }).select('organizationName status').sort({ organizationName: 1 }).lean() : [];
  const ids = docs.map((d) => d._id);
  const picks = new Map();
  if (chosen) {
    const picked = await Student.find({ _id: { $in: report.about.people ?? [] } }).select('_id').lean();
    const links = picked.length ? await Enrollment.find({ partner: { $in: ids }, student: { $in: picked.map((p) => p._id) } }).select('partner student').lean() : [];
    for (const p of report.about.pickedFor ?? []) if (ids.some((x) => x.equals(p))) picks.set(str(p), []);
    for (const l of links) { const list = picks.get(str(l.partner)) ?? []; if (!list.some((s) => s.equals(l.student))) list.push(l.student); picks.set(str(l.partner), list); }
  }
  const who = (d) => (picks.has(str(d._id)) ? plural(picks.get(str(d._id)).length, 'person', 'people') : 'all people');
  const scope = {
    partners: wanted && ids, picks, docs, chosen, own: Boolean(own), many: !own && (!wanted || ids.length > 1), missing: (wanted?.length ?? 0) - ids.length,
    // Only a report that chose exactly one of many partners carries that partner's name in its subject.
    only: !own && chosen && ids.length === 1 && wanted.length === 1 ? docs[0].organizationName : null,
    covers: wanted ? docs.map((d) => `${d.organizationName} (${who(d)})`).join(', ') || 'No partner' : 'All partners and direct students',
    short: wanted ? joined(docs.map((d) => d.organizationName)) || 'No partner' : 'All partners',
  };
  let users;
  scope.userIds = async () => {
    users ??= Student.distinct('user', { _id: { $in: await Enrollment.distinct('student', ownRows(scope)) } });
    return users;
  };
  return scope;
}

export const PLATFORM_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN];
/** Why a section cannot be used by this caller, or null. Partners never reach platform-only sections. */
export function sectionBlock(def, caller) {
  if (caller.partner) return def.only === 'platform' || def.platformOnly ? 'This covers all partners, so only the platform\'s staff can use it.' : null;
  if (def.superOnly && caller.user.role !== ROLES.SUPER_ADMIN) return 'Only a super admin can use this part.';
  if (def.permission && !can(caller.user, def.permission)) return `This part needs access to ${def.permission.split('.')[0]}. A super admin can give it to you.`;
  return null;
}
export const mayChoosePartners = (caller) => Boolean(caller.partner) || can(caller.user, 'partners.view');
export const mayListPeople = (caller) => Boolean(caller.partner) || (can(caller.user, 'partners.view') && can(caller.user, 'students.view'));

export const NO_OWNER = 'The person who set this report up no longer has an account, so it stopped.';
/** A report always runs with its owner's access as it is at that moment. */
export async function ownerCaller(report) {
  const user = await User.findOne({ _id: report.owner, isActive: true, deletedAt: null });
  if (!user) return { blocked: NO_OWNER };
  if (!report.partner) return PLATFORM_ROLES.includes(user.role) && can(user, 'reports.view') ? { user } : { blocked: 'The person who set this report up can no longer open reports, so it stopped.' };
  const partner = await Partner.findOne({ _id: report.partner, user: user._id, status: 'active' });
  return partner ? { user, partner } : { blocked: 'This partner account is not active, so its reports stopped.' };
}
export async function workspace(caller) {
  const { organizationName } = await Setting.current();
  return { product: organizationName, workspace: caller.partner?.organizationName ?? organizationName };
}

const BOARD = ['students.view', 'certificates.view', 'exams.view', 'payments.view', 'partners.view'];
/** What the summary shows depends on these rights of the owner, so a reader needs them too. */
export const boardNeeds = (caller) => (caller.partner ? [] : BOARD.filter((p) => can(caller.user, p)));
