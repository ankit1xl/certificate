import { Router } from 'express';
import * as admin from '../controllers/adminController.js';
import * as certs from '../controllers/certificateController.js';
import * as courses from '../controllers/courseController.js';
import * as leads from '../controllers/leadController.js';
import * as pricing from '../controllers/pricingController.js';
import { loadProfile, optionalAuth } from '../middleware/authMiddleware.js';
import { formLimiter } from '../middleware/rateLimitMiddleware.js';
import { validate } from '../middleware/validationMiddleware.js';
import { lead } from '../validators/index.js';

const r = Router();
r.get('/settings', admin.publicSettings);
r.get('/logo', certs.logo);
r.get('/courses', courses.publicList);
r.get('/courses/:slug', courses.publicDetail);
r.get('/pricing', optionalAuth, loadProfile, pricing.current);
r.post('/leads', formLimiter, validate(lead.create), leads.create);
export default r;
