import env from '../config/env.js';
import Course from '../models/Course.js';
import Setting from '../models/Setting.js';
import * as service from '../services/legalService.js';
import { reqCtx } from '../utils/audit.js';
import { ok } from '../utils/http.js';
import { SITE_PAGES } from '../utils/sitePages.js';

const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const url = (path, changed) => `<url><loc>${esc(env.APP_URL + path)}</loc>${changed ? `<lastmod>${changed.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`;

/** Every public page, the published courses and the legal pages that are switched on. */
export async function sitemap(_req, res) {
  const [courses, settings] = await Promise.all([Course.find({ isPublished: true, archivedAt: null }).select('slug updatedAt').sort({ slug: 1 }).lean(), Setting.current()]);
  const urls = [...SITE_PAGES.map((p) => url(p)), ...courses.map((c) => url(`/courses/${encodeURIComponent(c.slug)}`, c.updatedAt)), ...service.legalPaths(settings).map((p) => url(p, settings.legal[p.slice(1)].updatedAt))];
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
}
// /verify/<id> is not listed here: LinkedIn follows this file and must read those pages for its preview. They carry "noindex" instead (utils/spa.js).
const PRIVATE = ['/admin/', '/partner/', '/student/', '/r/', '/exports/', '/search', '/notifications', '/reset-password'];
export const robots = (_req, res) => { res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(`User-agent: *\n${PRIVATE.map((p) => `Disallow: ${p}\n`).join('')}\nSitemap: ${env.APP_URL}/sitemap.xml\n`); };

export const legal = async (req, res) => ok(res, await service.publicLegal(req.params.key));
export const updateLegal = async (req, res) => {
  await service.saveLegal(req.valid.params.key, req.valid.body, reqCtx(req));
  ok(res, null, req.valid.body.published ? 'Saved. The page is on the website.' : 'Saved. The page is not shown on the website.');
};
