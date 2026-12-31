// featureos:global-header@1.0.0
import User from '../models/User.js';
import UserNotification from '../models/UserNotification.js';
import { ROLES } from '../utils/constants.js';

/** b('Asha') marks the bold parts of a message: ['Welcome ', b('Asha')] */
export const b = (text) => ({ text, bold: true });
const toPart = (p) => { const part = typeof p === 'string' ? { text: p } : p; return { text: String(part?.text ?? '').slice(0, 500), bold: part?.bold === true }; };

/**
 * One row per recipient. userId may be a list, and actorId (who caused the event) is always left out.
 * parts is structured text, never HTML. It never throws: a notification must not break the work it reports.
 */
export async function notifyMany(messages) {
  try {
    const rows = messages.flatMap(({ userId, kind, parts, href, actorId }) => [...new Set([userId].flat().filter(Boolean).map(String))]
      .filter((user) => user !== String(actorId ?? ''))
      .map((user) => ({ user, kind, parts: parts.map(toPart).filter((p) => p.text), href })));
    if (rows.length) await UserNotification.insertMany(rows, { ordered: false });
  } catch (err) {
    console.error('Notifications were not saved:', err.message);
  }
}
export const notify = (message) => notifyMany([message]);

/** Active staff who hold a permission. Never throws, for the same reason. */
export async function staffWith(permission) {
  try {
    return (await User.find({ isActive: true, deletedAt: null, $or: [{ role: ROLES.SUPER_ADMIN }, { role: ROLES.ADMIN, permissions: permission }] }).select('_id').lean()).map((u) => String(u._id));
  } catch (err) {
    console.error('Notification recipients could not be read:', err.message);
    return [];
  }
}

/** Newest first. The cursor is the last row's time and id, so rows added meanwhile never shift a page. */
export async function listNotifications(userId, { filter, cursor, limit }) {
  const where = { user: userId, ...(filter === 'unread' && { readAt: null }) };
  if (cursor) {
    const at = new Date(cursor.at);
    where.$or = [{ createdAt: { $lt: at } }, { createdAt: at, _id: { $lt: cursor.id } }];
  }
  const [rows, unread] = await Promise.all([UserNotification.find(where).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean(), unreadCount(userId)]);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page.map((n) => ({ id: String(n._id), kind: n.kind, parts: n.parts, href: n.href, createdAt: n.createdAt, readAt: n.readAt ?? null })),
    nextCursor: rows.length > limit ? `${last.createdAt.getTime()}_${last._id}` : null, unread,
  };
}
export const unreadCount = (userId) => UserNotification.countDocuments({ user: userId, readAt: null });
/** False when the notification is not this person's. */
export async function markRead(userId, id) {
  await UserNotification.updateOne({ _id: id, user: userId, readAt: null }, { readAt: new Date() });
  return Boolean(await UserNotification.exists({ _id: id, user: userId }));
}
export const markAllRead = async (userId) => (await UserNotification.updateMany({ user: userId, readAt: null }, { readAt: new Date() })).modifiedCount;
