// featureos:global-header@1.0.0
// featureos:draggable-sidebar@1.1.1
import { Router } from 'express';
import * as c from '../controllers/headerController.js';
import { authenticate, loadProfile } from '../middleware/authMiddleware.js';
import { searchLimiter } from '../middleware/rateLimitMiddleware.js';
import { validate } from '../middleware/validationMiddleware.js';
import * as v from '../validators/header.js';

// Mounted at /api itself, so sign-in is asked for per route: an unknown address must still answer 404.
const r = Router();
const signedIn = [authenticate, loadProfile];
const search = [...signedIn, c.searchOn, searchLimiter];
r.get('/me', signedIn, c.me);
r.put('/me/preferences/sidebar-order', authenticate, validate(v.sidebarOrder), c.savePreference('sidebarOrder'));
r.put('/me/preferences/sidebar-width', authenticate, validate(v.sidebarWidth), c.savePreference('sidebarWidth'));
r.get('/search/palette', search, validate(v.palette), c.palette);
r.get('/search/modules', search, c.modules);
r.get('/search', search, validate(v.search), c.search);
r.get('/notifications/unread-count', authenticate, c.unreadCount);
r.get('/notifications', authenticate, validate(v.notifications), c.notifications);
r.post('/notifications/read-all', authenticate, c.markAllRead);
r.post('/notifications/:id/read', authenticate, validate(v.idParam), c.markRead);
export default r;
