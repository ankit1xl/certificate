// featureos:draggable-sidebar@1.1.1
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import User from '../models/User.js';
import Session from '../models/Session.js';
import LoginHistory from '../models/LoginHistory.js';
import Partner from '../models/Partner.js';
import AppError from '../utils/AppError.js';
import Attempts from '../utils/attempts.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { ROLES } from '../utils/constants.js';
import { queueEmail } from './emailService.js';

// Wrong passwords are counted per email and address, whether or not the account exists. That way the answer does not
// reveal accounts, and a stranger cannot lock the owner out. The second limit slows guessing from many addresses.
const failedHere = new Attempts('login', 5, 15);
const failedAnywhere = new Attempts('login-all', 100, 60);
const resetEmails = new Attempts('reset-email', 3, 60);
const pair = (email, ip) => `${email}|${ip}`;
const ROTATION_GRACE_MS = 30_000;
const refreshExpiry = () => new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 86_400_000);
// Compared against when the account does not exist, so response time does not reveal registered emails.
const decoyHash = User.hashPassword(randomToken());

const signAccess = (user, session) => jwt.sign(
  { sub: String(user._id), sid: String(session._id) }, env.JWT_ACCESS_SECRET,
  { expiresIn: `${env.ACCESS_TOKEN_MINUTES}m`, algorithm: 'HS256' },
);
export const verifyAccess = (token) => jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });

export async function login({ email, password }, client) {
  const user = await User.findOne({ email, deletedAt: null }).select('+passwordHash');
  const record = (success, reason) => LoginHistory.create({ user: user?._id, email, success, reason, ...client });
  const bad = () => new AppError(401, 'Email or password is incorrect', { code: 'BAD_CREDENTIALS' });

  // Counted before the password is checked, so parallel guesses cannot slip past the limit.
  const allowed = await failedHere.allow(pair(email, client.ip));
  const underAttack = allowed && await failedAnywhere.isOver(email);
  if (!allowed || (underAttack && !(user && await LoginHistory.exists({ user: user._id, ip: client.ip, success: true })))) {
    await record(false, 'too_many_attempts');
    throw new AppError(429, 'Too many failed attempts. Try again later or reset your password.', { code: 'TOO_MANY_ATTEMPTS' });
  }
  if (!user?.passwordHash) await new User({ passwordHash: await decoyHash }).checkPassword(password);
  if (!user || !(await user.checkPassword(password))) {
    await failedAnywhere.allow(email);
    await record(false, 'bad_credentials');
    throw bad();
  }
  await failedHere.clear(pair(email, client.ip));
  if (!user.isActive) {
    await record(false, 'inactive');
    throw new AppError(403, 'This account is deactivated. Contact support.', { code: 'INACTIVE' });
  }
  if (user.role === ROLES.PARTNER) {
    const partner = await Partner.findOne({ user: user._id });
    if (partner?.status !== 'active') {
      await record(false, `partner_${partner?.status}`);
      const text = {
        pending: 'Your application is waiting for approval. We will email you when it is reviewed.',
        rejected: 'Your partner application was not approved.',
      }[partner?.status] ?? 'This partner account is deactivated. Contact support.';
      throw new AppError(403, text, { code: 'PARTNER_NOT_ACTIVE' });
    }
  }
  const { preferences } = await User.findOneAndUpdate({ _id: user._id }, { lastLoginAt: new Date() }).select('+preferences').lean();
  await record(true);
  const refreshToken = randomToken(48);
  const session = await Session.create({ user: user._id, tokenHash: sha256(refreshToken), expiresAt: refreshExpiry(), ...client });
  return { user: { ...user.toPublic(), preferences: preferences ?? {} }, accessToken: signAccess(user, session), refreshToken };
}

export async function refresh(token) {
  const expired = () => new AppError(401, 'Your session has ended. Sign in again.', { code: 'SESSION_ENDED' });
  if (!token) throw expired();
  const hash = sha256(token);
  const next = randomToken(48);
  // Atomic rotation: only one caller can exchange a given token.
  let session = await Session.findOneAndUpdate(
    { tokenHash: hash, revokedAt: null, expiresAt: { $gt: new Date() } },
    { tokenHash: sha256(next), previousTokenHash: hash, rotatedAt: new Date(), expiresAt: refreshExpiry() },
    { returnDocument: 'after' },
  );
  let refreshToken = next;
  if (!session) {
    session = await Session.findOne({ previousTokenHash: hash, revokedAt: null });
    if (!session) throw expired();
    if (Date.now() - session.rotatedAt.getTime() > ROTATION_GRACE_MS) {
      // An old token replayed later means it was copied: end the session.
      await Session.updateOne({ _id: session._id }, { revokedAt: new Date() });
      throw expired();
    }
    refreshToken = null; // Another tab rotated a moment ago and the browser already holds the new cookie.
  }
  const user = await User.findOne({ _id: session.user, isActive: true, deletedAt: null }).select('+preferences');
  if (!user) throw expired();
  return { user: { ...user.toPublic(), preferences: user.preferences ?? {} }, accessToken: signAccess(user, session), refreshToken };
}

export const logout = (token) => token
  && Session.updateOne({ $or: [{ tokenHash: sha256(token) }, { previousTokenHash: sha256(token) }] }, { revokedAt: new Date() });
export const revokeSessions = (userId, exceptId) => Session.updateMany(
  { user: userId, revokedAt: null, ...(exceptId && { _id: { $ne: exceptId } }) }, { revokedAt: new Date() },
);

/** Issues a single-use password link. Only its hash is stored. */
export async function createPasswordLink(userId, minutes, kind = 'reset') {
  const token = randomToken();
  await User.updateOne({ _id: userId }, { [`${kind}TokenHash`]: sha256(token), [`${kind}TokenExpires`]: new Date(Date.now() + minutes * 60_000) });
  return `${env.APP_URL}/reset-password?token=${token}`;
}
export async function forgotPassword(email) {
  const user = await User.findOne({ email, isActive: true, deletedAt: null });
  if (!user || !(await resetEmails.allow(email))) return; // same reply either way
  await queueEmail({ user: user._id, to: user.email, template: 'passwordReset', data: { name: user.name, url: await createPasswordLink(user._id, 30) } });
}
export async function resetPassword(token, password, client) {
  const live = (kind) => ({ [`${kind}TokenHash`]: sha256(token), [`${kind}TokenExpires`]: { $gt: new Date() } });
  const passwordHash = await User.hashPassword(password);
  const user = await User.findOneAndUpdate(
    { $or: [live('reset'), live('invite')], isActive: true, deletedAt: null },
    { $set: { passwordHash }, $unset: { resetTokenHash: 1, resetTokenExpires: 1, inviteTokenHash: 1, inviteTokenExpires: 1 } },
  );
  if (!user) throw new AppError(400, 'This link is invalid or has expired. Request a new one.', { code: 'BAD_TOKEN' });
  await Promise.all([failedHere.clear(pair(user.email, client.ip)), revokeSessions(user._id)]);
}
export async function changePassword(userId, sessionId, current, next) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!(await user.checkPassword(current))) throw new AppError(400, 'Current password is incorrect', { code: 'BAD_CREDENTIALS' });
  await User.updateOne({ _id: userId }, { passwordHash: await User.hashPassword(next) });
  await revokeSessions(userId, sessionId);
}
/** Sends the "set your password" email to accounts created on someone's behalf. */
export async function inviteUser(user) {
  await queueEmail({ user: user._id, to: user.email, template: 'accountCreated', data: { name: user.name, url: await createPasswordLink(user._id, 7 * 24 * 60, 'invite') } });
  await User.updateOne({ _id: user._id }, { invitedAt: new Date() });
}
