// featureos:global-header@1.0.0
// featureos:draggable-sidebar@1.1.1
import env from '../config/env.js';
import Setting from '../models/Setting.js';
import User from '../models/User.js';
import * as inbox from '../services/notifyService.js';
import { modulesFor, searchAll, searchPalette } from '../services/search/index.js';
import AppError, { notFound } from '../utils/AppError.js';
import { ok } from '../utils/http.js';

const caller = (req) => ({ user: req.user, partner: req.partner, student: req.student });

export const me = async (req, res) => {
  const { _id, name, email, role } = req.user;
  const settings = req.partner ? null : await Setting.current();
  const company = req.partner ? { id: String(req.partner._id), name: req.partner.organizationName } : { id: settings._id, name: settings.organizationName };
  ok(res, { id: String(_id), name, email, role, avatarUrl: null, company, searchEnabled: env.GLOBAL_SEARCH });
};

/** The person's own menu. One value at a time, so a problem with one never touches the other. */
export const savePreference = (key) => async (req, res) => {
  const { value } = req.valid.body;
  await User.updateOne({ _id: req.user._id }, { $set: { [`preferences.${key}`]: value } }, { timestamps: false });
  ok(res, { value });
};

export function searchOn(_req, _res, next) {
  if (!env.GLOBAL_SEARCH) throw new AppError(404, 'Search is turned off', { code: 'SEARCH_OFF' });
  next();
}
export const palette = async (req, res) => ok(res, await searchPalette(caller(req), req.valid.query));
export const search = async (req, res) => ok(res, await searchAll(caller(req), req.valid.query));
export const modules = (req, res) => ok(res, modulesFor(caller(req)));

export const unreadCount = async (req, res) => ok(res, { count: await inbox.unreadCount(req.user._id) });
export const notifications = async (req, res) => ok(res, await inbox.listNotifications(req.user._id, req.valid.query));
export const markRead = async (req, res) => {
  if (!(await inbox.markRead(req.user._id, req.valid.params.id))) throw notFound('Notification');
  res.status(204).end();
};
export const markAllRead = async (req, res) => ok(res, { updated: await inbox.markAllRead(req.user._id) });
