import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import env from '../config/env.js';
import Certificate from '../models/Certificate.js';
import { verificationUrl } from '../services/qrService.js';
import AppError from './AppError.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const FRESH = 5 * 60_000;
let fetched = { html: null, at: 0 };
/** The page from disk. On Vercel it may not be packed with the function, so it is then read from the website and kept a few minutes: a newer deployment has other file names in it. */
async function readPage() {
  try { return await fs.readFile(path.join(env.frontendDist, 'index.html'), 'utf8'); } catch (err) {
    if (err.code !== 'ENOENT' || !env.onVercel) throw err;
  }
  if (Date.now() - fetched.at < FRESH) return fetched.html;
  try {
    const res = await fetch(`${env.APP_URL}/index.html`, { signal: AbortSignal.timeout(8000) });
    const html = await res.text();
    if (!res.ok || !html.includes('id="root"')) throw new Error(`status ${res.status}`);
    fetched = { html, at: Date.now() };
  } catch (err) {
    console.error(`The page could not be read from ${env.APP_URL}/index.html:`, err.message);
    if (!fetched.html) throw new AppError(503, 'The page could not be loaded. Refresh in a minute.', { code: 'PAGE_UNAVAILABLE' });
  }
  return fetched.html;
}

/** Serves the React page. Verification links also get preview tags, because LinkedIn does not run JavaScript. */
export async function servePage(req, res) {
  let html = await readPage();
  // Verification pages show a name, so search engines leave them out.
  if (/^\/(verify|r)\/./.test(req.path)) res.set('X-Robots-Tag', 'noindex');
  const id = /^\/verify\/([\w-]{1,40})\/?$/.exec(req.path)?.[1]?.toUpperCase();
  // Without the database the page still opens and explains the problem itself.
  const cert = id && mongoose.connection.readyState === 1 && await Certificate.findOne({ certificateId: id, status: 'valid' }).select('courseName type organizationName certificateId').lean()
    .catch((err) => { console.error('Preview tags could not be read:', err.message); return null; });
  if (cert) {
    const title = `${cert.courseName}: verified ${cert.type} certificate`;
    const tags = { 'og:title': title, 'og:description': `Issued by ${cert.organizationName}. Open to verify this certificate.`, 'og:url': verificationUrl(cert.certificateId), 'og:type': 'website', 'og:site_name': cert.organizationName };
    html = html.replace(/<title>.*?<\/title>/s, () => `<title>${esc(title)}</title>${Object.entries(tags).map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`).join('')}`);
  }
  res.type('html').set('Cache-Control', 'no-cache').send(html);
}
