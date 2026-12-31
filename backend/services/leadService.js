import env from '../config/env.js';
import Course from '../models/Course.js';
import Lead from '../models/Lead.js';
import Setting from '../models/Setting.js';
import User from '../models/User.js';
import { notFound } from '../utils/AppError.js';
import AppError from '../utils/AppError.js';
import { ADMIN_ROLES } from '../utils/constants.js';
import { audit } from '../utils/audit.js';
import Attempts from '../utils/attempts.js';
import { queueEmail, queueEmails } from './emailService.js';
import { b, notify, staffWith } from './notifyService.js';
import { syncSearch } from './search/index.js';

// The form accepts any address, so nobody can use it to flood someone else's inbox.
const thanks = new Attempts('lead-email', 2, 24 * 60);

/** Every website form ends here, including partner registration. */
export async function createLead(data, { acknowledge = true, alreadyNotified = [] } = {}) {
  if (data.course && !(await Course.exists({ _id: data.course, isPublished: true, archivedAt: null }))) throw notFound('Course');
  const lead = await Lead.create({ ...data, history: [{ change: `Received from ${data.source}`, byName: 'Website' }] });
  await syncSearch('leads', lead._id);
  const team = (await staffWith('leads.manage')).filter((id) => !alreadyNotified.includes(id));
  await notify({ userId: team, kind: 'lead_new', parts: ['New lead: ', b(lead.name), ` from ${lead.source}`], href: `/admin/leads?open=${lead._id}` });
  const settings = await Setting.current();
  await queueEmails([
    { to: settings.leadNotificationEmail || settings.supportEmail, template: 'leadAdmin', data: { name: lead.name, email: lead.email, phone: lead.phone, message: lead.message, source: lead.source, url: `${env.APP_URL}/admin/leads?open=${lead._id}` } },
    ...(acknowledge && await thanks.allow(lead.email) ? [{ to: lead.email, template: 'leadAck', data: { name: lead.name } }] : []),
  ]);
  return lead;
}

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : 'none');
export async function updateLead(id, data, ctx) {
  const lead = await Lead.findOne({ _id: id, deletedAt: null });
  if (!lead) throw notFound('Lead');
  const changes = [];
  let assignee;
  let mail;
  if (data.status && data.status !== lead.status) {
    changes.push(`Status: ${lead.status} to ${data.status}`);
    lead.convertedAt = data.status === 'converted' ? new Date() : undefined;
  }
  if (data.priority && data.priority !== lead.priority) changes.push(`Priority: ${lead.priority} to ${data.priority}`);
  if (data.assignedTo !== undefined && String(data.assignedTo ?? '') !== String(lead.assignedTo ?? '')) {
    const staff = data.assignedTo && await User.findOne({ _id: data.assignedTo, role: { $in: ADMIN_ROLES }, isActive: true });
    if (data.assignedTo && !staff) throw new AppError(422, 'Leads can only be assigned to active staff');
    assignee = staff?._id;
    if (staff && !staff._id.equals(ctx.user._id)) mail = { user: staff._id, to: staff.email, template: 'leadAssigned', data: { name: staff.name, by: ctx.user.name, lead: lead.name, url: `${env.APP_URL}/admin/leads?open=${lead._id}` } };
    changes.push(staff ? `Assigned to ${staff.name}` : 'Unassigned');
  }
  if (data.followUpAt !== undefined && day(data.followUpAt) !== day(lead.followUpAt)) changes.push(`Follow-up: ${day(data.followUpAt)}`);
  const { note, ...fields } = data;
  lead.set(fields);
  if (note) { lead.notes.push({ text: note, by: ctx.user._id, byName: ctx.user.name }); changes.push('Note added'); }
  lead.history.push(...changes.map((change) => ({ change, by: ctx.user._id, byName: ctx.user.name })));
  await lead.save();
  await syncSearch('leads', lead._id);
  if (mail) await queueEmail(mail);
  await notify({ userId: assignee, actorId: ctx.user._id, kind: 'lead_assigned', parts: [b(ctx.user.name), ' assigned you the lead ', b(lead.name)], href: `/admin/leads?open=${lead._id}` });
  if (changes.length) await audit(ctx, 'lead.updated', 'Lead', id, { summary: changes.join('; ') });
  return lead;
}
