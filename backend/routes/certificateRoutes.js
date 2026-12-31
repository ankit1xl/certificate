import { Router } from 'express';
import * as c from '../controllers/certificateController.js';
import { authenticate, loadProfile } from '../middleware/authMiddleware.js';
import { verifyLimiter } from '../middleware/rateLimitMiddleware.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validate } from '../middleware/validationMiddleware.js';
import { certificate as v } from '../validators/index.js';
import { idParam } from '../validators/common.js';

const r = Router();
const manage = requirePermission('certificates.manage');
r.get('/verify/:certificateId', verifyLimiter, validate(v.verify), c.verify);
r.use(authenticate, loadProfile);
r.post('/generate', manage, validate(v.generate), c.generate);
r.get('/:id', validate(idParam), c.detail);
r.get('/:id/download', validate(idParam), c.download);
r.post('/:id/revoke', manage, validate(v.reason), c.revoke);
r.post('/:id/reissue', manage, validate(v.reason), c.reissue);
export default r;
