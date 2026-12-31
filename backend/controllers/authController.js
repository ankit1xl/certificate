import env from '../config/env.js';
import Session from '../models/Session.js';
import Setting from '../models/Setting.js';
import * as auth from '../services/authService.js';
import { registerStudent } from '../services/accountService.js';
import { queryAll, querySource } from '../services/tables/index.js';
import AppError, { notFound } from '../utils/AppError.js';
import { ok, paged } from '../utils/http.js';
import { tableQuery } from '../utils/query.js';

const COOKIE = 'refresh_token';
const cookie = { httpOnly: true, secure: env.isProd && env.APP_URL.startsWith('https'), sameSite: 'strict', path: '/api/auth' };
const client = (req) => ({ ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) });
function respond(res, { user, accessToken, refreshToken }) {
  if (refreshToken) res.cookie(COOKIE, refreshToken, { ...cookie, maxAge: env.REFRESH_TOKEN_DAYS * 86_400_000 });
  ok(res, { user, accessToken });
}
export const login = async (req, res) => respond(res, await auth.login(req.valid.body, client(req)));
export const refresh = async (req, res) => {
  try { respond(res, await auth.refresh(req.cookies[COOKIE])); } catch (err) { if (err.status === 401) res.clearCookie(COOKIE, cookie); throw err; }
};
export const logout = async (req, res) => {
  await auth.logout(req.cookies[COOKIE]);
  res.clearCookie(COOKIE, cookie);
  ok(res, null, 'Signed out');
};
export const register = async (req, res) => {
  if (!(await Setting.current()).allowStudentRegistration) throw new AppError(403, 'Student registration is closed', { code: 'REGISTRATION_CLOSED' });
  await registerStudent(req.valid.body);
  ok(res, null, 'Check your email for a link to set your password.', 202);
};
export const forgotPassword = async (req, res) => {
  await auth.forgotPassword(req.valid.body.email);
  ok(res, null, 'If that email has an account, a reset link is on its way.');
};
export const resetPassword = async (req, res) => {
  await auth.resetPassword(req.valid.body.token, req.valid.body.password, client(req));
  ok(res, null, 'Password saved. You can sign in now.');
};
export const changePassword = async (req, res) => {
  await auth.changePassword(req.user._id, req.sessionId, req.valid.body.currentPassword, req.valid.body.password);
  ok(res, null, 'Password changed. Other devices were signed out.');
};
export const security = async (req, res) => {
  const [sessions, history] = await Promise.all([
    queryAll('my-devices', req).then((page) => page.items),
    querySource('my-logins', req, { limit: 20 }).then((page) => page.items),
  ]);
  ok(res, { sessions, history });
};
export const devices = async (req, res) => paged(res, await querySource('my-devices', req, tableQuery(req.valid.query)));
export const logins = async (req, res) => paged(res, await querySource('my-logins', req, tableQuery(req.valid.query)));
export const revokeSession = async (req, res) => {
  const { matchedCount } = await Session.updateOne({ _id: req.valid.params.id, user: req.user._id }, { revokedAt: new Date() });
  if (!matchedCount) throw notFound('Session');
  ok(res, null, 'Device signed out');
};
