import AuditLog from '../models/AuditLog.js';

/** ctx: { user, ip } taken from the request, or undefined for system actions. */
export const audit = (ctx, action, entityType, entityId, { summary, before, after } = {}) =>
  AuditLog.create({
    actor: ctx?.user?._id, actorName: ctx?.user?.name ?? 'System', actorRole: ctx?.user?.role ?? 'system',
    action, entityType, entityId: String(entityId), summary, before, after, ip: ctx?.ip,
  });
export const reqCtx = (req) => ({ user: req.user, ip: req.ip });
