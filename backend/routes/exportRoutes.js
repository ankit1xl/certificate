// featureos:export-anywhere@1.0.1
import { Router } from 'express';
import * as c from '../controllers/exportController.js';
import { authenticate, loadProfile } from '../middleware/authMiddleware.js';
import { limiter } from '../middleware/rateLimitMiddleware.js';
import { validate } from '../middleware/validationMiddleware.js';
import * as v from '../validators/export.js';

/** Building files is the most expensive thing a signed-in person can ask for, so it is counted for each person. */
const buildLimiter = limiter(5, 100, 'Too many exports. Wait a few minutes and try again.', { shared: 'export', keyGenerator: (req) => String(req.user._id) });

const r = Router();
r.use(authenticate, loadProfile);
r.get('/sources/:key', validate(v.source), c.source);
r.post('/count', validate(v.count), c.count);
r.post('/preview', buildLimiter, validate(v.create), c.preview);
r.get('/preview/:token/download', validate(v.token), c.previewDownload);
r.post('/', buildLimiter, validate(v.create), c.create);
r.get('/jobs/:id', validate(v.job), c.job);
r.get('/jobs/:id/download', validate(v.job), c.jobDownload);
export default r;
