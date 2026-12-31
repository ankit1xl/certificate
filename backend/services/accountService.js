import Partner from '../models/Partner.js';
import Student from '../models/Student.js';
import User from '../models/User.js';
import env from '../config/env.js';
import AppError, { isDuplicateKey, notFound } from '../utils/AppError.js';
import { audit } from '../utils/audit.js';
import { ADMIN_ROLES, ROLES } from '../utils/constants.js';
import { forgotPassword, inviteUser, revokeSessions } from './authService.js';
import { queueEmail } from './emailService.js';
import { createLead } from './leadService.js';
import { b, notify, staffWith } from './notifyService.js';
import { createRegistrationPayment } from './paymentService.js';
import { syncSearch } from './search/index.js';
import { withDocuments } from './partnerDocuments.js';

const emailTaken = () => new AppError(409, 'This email is already in use', { code: 'EMAIL_TAKEN', details: { email: 'This email is already in use' } });

/** Creates the login first, then its profile; removes the login if the profile fails. */
async function createAccount(userData, createProfile) {
  let user;
  try {
    user = await User.create(userData);
  } catch (err) {
    throw isDuplicateKey(err) ? emailTaken() : err;
  }
  try {
    return { user, profile: await createProfile(user) };
  } catch (err) {
    await User.deleteOne({ _id: user._id });
    throw isDuplicateKey(err) ? emailTaken() : err;
  }
}

export async function createStudent({ name, email, phone, address }, source, ctx) {
  const deleted = await Student.findOne({ email, deletedAt: { $ne: null } });
  if (deleted && source === 'admin') {
    deleted.set({ name, phone, address, isActive: true, deletedAt: undefined });
    await deleted.save();
    await User.updateOne({ _id: deleted.user }, { $set: { name, isActive: true }, $unset: { deletedAt: 1 } });
    await inviteUser(await User.findById(deleted.user));
    await audit(ctx, 'student.restored', 'Student', deleted._id, { summary: name });
    await syncSearch('students', deleted._id);
    return deleted;
  }
  const { user, profile } = await createAccount({ name, email, role: ROLES.STUDENT }, (u) => Student.create({ user: u._id, name, email, phone, address, source }));
  await inviteUser(user);
  await audit(ctx, 'student.created', 'Student', profile._id, { summary: name });
  await syncSearch('students', profile._id);
  return profile;
}
/** The password is set through an emailed link, which also proves the address belongs to the person. */
export async function registerStudent(data) {
  try {
    await createStudent(data, 'self');
  } catch (err) {
    if (err.code !== 'EMAIL_TAKEN') throw err;
    await forgotPassword(data.email); // same reply either way, so registered emails are not revealed
  }
}
export async function updateStudent(id, data, ctx) {
  const student = await Student.findOne({ _id: id, deletedAt: null });
  if (!student) throw notFound('Student');
  const before = student.toObject();
  student.set(data);
  await student.save();
  await User.updateOne({ _id: student.user }, { name: student.name, isActive: student.isActive });
  await syncSearch('students', student._id);
  if (data.isActive === false) await revokeSessions(student.user);
  await audit(ctx, 'student.updated', 'Student', id, { summary: student.name, before, after: student.toObject() });
  return student;
}
export async function deleteStudent(id, ctx) {
  const student = await Student.findOneAndUpdate({ _id: id, deletedAt: null }, { deletedAt: new Date(), isActive: false });
  if (!student) throw notFound('Student');
  await User.updateOne({ _id: student.user }, { deletedAt: new Date(), isActive: false });
  await syncSearch('students', student._id);
  await revokeSessions(student.user);
  await audit(ctx, 'student.deleted', 'Student', id, { summary: student.name });
}

export async function registerPartner({ password, email, ...data }, files = {}) {
  if (data.country !== 'IN') delete data.gstNumber; // GST numbers are Indian
  const passwordHash = await User.hashPassword(password);
  const { user, profile } = await withDocuments(data.country, files, (documents) => createAccount({ name: data.contactPerson, email, role: ROLES.PARTNER, passwordHash }, (u) => Partner.create({ ...data, documents, email, user: u._id })));
  await queueEmail({ user: user._id, to: email, template: 'partnerReceived', data: { name: data.contactPerson, organization: data.organizationName } });
  await syncSearch('partners', profile._id);
  const reviewers = await staffWith('partners.manage');
  await notify({ userId: reviewers, actorId: user._id, kind: 'partner_applied', parts: [b(data.organizationName), ' applied to become a partner'], href: `/admin/partners/${profile._id}` });
  // The application is also a lead; people who were just told about it are not told twice.
  await createLead({ name: data.contactPerson, email, phone: data.phone, organization: data.organizationName, source: 'Partner registration', enquiryType: 'partner' }, { acknowledge: false, alreadyNotified: reviewers });
  return profile;
}
const ALLOWED = { active: ['pending', 'rejected', 'inactive'], rejected: ['pending'], inactive: ['active'] };
export async function setPartnerStatus(id, { status, reason }, ctx) {
  const partner = await Partner.findOneAndUpdate(
    { _id: id, status: { $in: ALLOWED[status] } }, { status, statusReason: reason, ...(status === 'active' && { approvedAt: new Date(), approvedBy: ctx.user._id }) },
  );
  if (!partner) {
    const current = await Partner.findById(id);
    throw current ? new AppError(409, `This partner is ${current.status} and cannot be changed to ${status}`) : notFound('Partner');
  }
  await syncSearch('partners', partner._id);
  if (status === 'active') await createRegistrationPayment(id);
  else await revokeSessions(partner.user);
  await audit(ctx, `partner.${status}`, 'Partner', id, { summary: `${partner.organizationName}${reason ? `: ${reason}` : ''}` });
  const mail = { user: partner.user, to: partner.email };
  const data = { name: partner.contactPerson, organization: partner.organizationName, reason, url: `${env.APP_URL}/login` };
  if (status === 'active' && partner.status !== 'inactive') {
    await queueEmail({ ...mail, template: 'partnerApproved', data });
    await notify({ userId: partner.user, actorId: ctx.user._id, kind: 'partner_approved', parts: [b(partner.organizationName), ' was approved. You can now upload students.'], href: '/partner/dashboard' });
  }
  if (status === 'rejected') await queueEmail({ ...mail, template: 'partnerRejected', data });
  return Partner.findById(id);
}

export async function createStaff({ name, email, permissions }, ctx) {
  let user;
  try { user = await User.create({ name, email, permissions, role: ROLES.ADMIN }); } catch (err) { throw isDuplicateKey(err) ? emailTaken() : err; }
  await inviteUser(user);
  await audit(ctx, 'staff.created', 'User', user._id, { summary: `${name} (${permissions.length} permissions)` });
  return user;
}
export async function updateStaff(id, data, ctx) {
  const user = await User.findOne({ _id: id, role: { $in: ADMIN_ROLES } });
  if (!user) throw notFound('Staff member');
  if (user.role === ROLES.SUPER_ADMIN) throw new AppError(403, 'A super admin account cannot be changed here');
  const before = user.toPublic();
  user.set(data);
  await user.save();
  if (data.isActive === false) await revokeSessions(id);
  await audit(ctx, 'staff.updated', 'User', id, { summary: user.name, before, after: { ...user.toPublic(), isActive: user.isActive } });
  return user;
}
