import Partner from '../models/Partner.js';
import Session from '../models/Session.js';
import Student from '../models/Student.js';
import User from '../models/User.js';
import { verifyAccess } from '../services/authService.js';
import AppError from '../utils/AppError.js';
import { ROLES } from '../utils/constants.js';
import { noted } from '../utils/noted.js';

const unauthorized = () => new AppError(401, 'Sign in to continue', { code: 'UNAUTHENTICATED' });

async function identify(req) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) return false;
  let claims;
  try { claims = verifyAccess(token); } catch { return false; }
  // Checked on every request so sign-out and deactivation take effect at once.
  const [user, session] = await Promise.all([
    User.findOne({ _id: claims.sub, isActive: true, deletedAt: null }), Session.exists({ _id: claims.sid, user: claims.sub, revokedAt: null }),
  ]);
  if (!user || !session) return false;
  req.user = user;
  req.sessionId = claims.sid;
  return true;
}
export const authenticate = noted(async (req, _res, next) => {
  if (!(await identify(req))) throw unauthorized();
  next();
}, { auth: 'required' });
export const optionalAuth = noted(async (req, _res, next) => {
  await identify(req);
  next();
}, { auth: 'optional' });

/** Attaches the profile that scopes every portal query to its owner. */
export const loadProfile = noted(async (req, _res, next) => {
  if (req.user?.role === ROLES.STUDENT) {
    req.student = await Student.findOne({ user: req.user._id, deletedAt: null });
    if (!req.student) throw unauthorized();
  } else if (req.user?.role === ROLES.PARTNER) {
    req.partner = await Partner.findOne({ user: req.user._id, status: 'active' });
    if (!req.partner) throw new AppError(403, 'This partner account is not active', { code: 'PARTNER_NOT_ACTIVE' });
  }
  next();
}, { profile: true });
