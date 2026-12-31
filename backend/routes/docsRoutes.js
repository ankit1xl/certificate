import { Router } from 'express';
import path from 'node:path';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/roleMiddleware.js';
import { buildDocument } from '../openapi/index.js';

const at = (folder) => path.join(import.meta.dirname, '..', folder);
const PAGE = at('openapi/page');
const SWAGGER = at('node_modules/swagger-ui-dist');
/** Only what the page needs. vercel.json lists the same files, because Vercel packs only what it is told. */
export const FILES = { 'page.css': PAGE, 'start.js': PAGE, 'swagger-ui.css': SWAGGER, 'swagger-ui-bundle.js': SWAGGER };

let document;
const r = Router();
// Only for super admins. The page itself is an empty frame that anybody may load; a browser cannot send the sign-in with an address,
// so page/start.js signs in with the cookie and then asks for the document.
r.get('/openapi.json', authenticate, requireRole('super_admin'), (req, res) => { document ??= buildDocument(req.app); res.set('Cache-Control', 'private, no-store').json(document); });
r.get('/docs', (_req, res) => res.set({ 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex' }).sendFile('index.html', { root: PAGE }));
r.use('/docs', (req, res, next) => {
  const name = req.path.slice(1);
  if (!Object.hasOwn(FILES, name)) return next();
  return res.sendFile(name, { root: FILES[name], maxAge: '1h' });
});
export default r;
