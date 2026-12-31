/* featureos:scheduled-reports-module@1.0.8 */
import { Router } from 'express';
import * as c from '../controllers/scheduledReportController.js';
import { authenticate, loadProfile } from '../middleware/authMiddleware.js';
import { limiter } from '../middleware/rateLimitMiddleware.js';
import { can, requireRole } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validationMiddleware.js';
import AppError from '../utils/AppError.js';
import { noted } from '../utils/noted.js';
import * as v from '../validators/scheduledReport.js';

const person = (req) => String(req.user._id);
/** Making files and emails is heavy, so each person gets a fair share. */
const build = limiter(1, 60, 'Too many previews in a minute. Wait a moment and try again.', { shared: 'report-preview', keyGenerator: person });
const TOO_MANY = 'Too many emails in a minute. Wait a moment and try again.';
const mail = limiter(1, 10, TOO_MANY, { shared: 'report-send', keyGenerator: person });
const testMail = limiter(1, 10, TOO_MANY, { shared: 'report-test', keyGenerator: person });
/** Partners always may use their own reports; staff need the permission. */
const may = (permission) => noted((req, _res, next) => { if (!req.partner && !can(req.user, permission)) throw new AppError(403, 'You do not have permission to do this', { code: 'FORBIDDEN' }); next(); }, { permission });
const manage = may('reports.manage');

/** Signed-in routes, mounted at /api/scheduled-reports. */
const r = Router();
r.use(authenticate, requireRole('super_admin', 'admin', 'partner'), loadProfile, may('reports.view'));
r.get('/options', c.options);
r.get('/people', validate(v.people), c.people);
r.get('/partners', validate(v.partners), c.partners);
// Looking at a saved report needs no more than the right to open it.
r.post('/preview', build, validate(v.preview), (req, res, next) => (req.valid.body.id ? next() : manage(req, res, next)), c.preview);
r.post('/schedule', manage, validate(v.scheduleOnly), c.schedule);
r.post('/login-size', manage, build, validate(v.report), c.loginSize);
r.post('/test', manage, testMail, validate(v.report), c.test);
r.get('/sends', validate(v.sends), c.sends);
r.get('/sends/:id', validate(v.one), c.send);
r.get('/sends/:id/:kind', validate(v.file), c.sendFileOf);
r.get('/', validate(v.list), c.list);
r.post('/', manage, validate(v.save), c.create);
r.get('/:id', validate(v.one), c.read);
r.put('/:id', manage, validate(v.update), c.update);
r.delete('/:id', manage, validate(v.one), c.remove);
r.post('/:id/state', manage, validate(v.state), c.setState);
r.post('/:id/send-now', manage, mail, validate(v.one), c.sendNow);

/** No sign-in, mounted at /api/report-links. The token in the address is the credential. */
export const publicReportRoutes = Router();
publicReportRoutes.use(limiter(1, 60, 'Too many requests. Wait a minute and try again.', { shared: 'report-link' }), c.guard);
// The email that asks for permission. Opening it only shows the question; the button posts the answer.
publicReportRoutes.get('/confirm/:token', validate(v.link), c.ask);
publicReportRoutes.post('/confirm/:token', validate(v.link), c.confirm);
publicReportRoutes.post('/confirm/:token/stop', validate(v.link), c.refuse);
publicReportRoutes.get('/:token', validate(v.link), c.link);
publicReportRoutes.get('/:token/:kind', validate(v.linkFile), c.linkFile);
publicReportRoutes.post('/:token/stop', validate(v.link), c.stop);
publicReportRoutes.post('/:token/resume', validate(v.link), c.resume);
export default r;
