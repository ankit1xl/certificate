import AppError from '../utils/AppError.js';
import { ROLES } from '../utils/constants.js';
import { noted } from '../utils/noted.js';

const forbidden = () => new AppError(403, 'You do not have permission to do this', { code: 'FORBIDDEN' });

export const requireRole = (...roles) => noted((req, _res, next) => {
  if (!roles.includes(req.user?.role)) throw forbidden();
  next();
}, { roles });
/** "x.manage" also grants "x.view". */
export const can = (user, permission) => user.role === ROLES.SUPER_ADMIN
  || (user.role === ROLES.ADMIN && (user.permissions.includes(permission) || user.permissions.includes(permission.replace('.view', '.manage'))));
export const requirePermission = (permission) => noted((req, _res, next) => {
  if (!req.user || !can(req.user, permission)) throw forbidden();
  next();
}, { permission });
