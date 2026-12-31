// The entry point on Vercel. api/index.js hands every request for /api, /verify, /robots.txt and /sitemap.xml to it. On a normal server use server.js.
import http from 'node:http';

process.env.VERCEL ??= '1';
process.env.NODE_ENV ??= 'production';

let loading;
// Loaded on the first request, so a missing setting becomes a readable answer instead of a crash.
const load = () => (loading ??= Promise.all([import('./app.js'), import('./services/startup.js'), import('./services/worker.js')]).then(([{ default: app }, { ready }, { runJobsSoon }]) => ({ app, ready, runJobsSoon })));

// Vercel may add its own versions of these to the request and response. Express has its own.
const HELPERS = [['body', 'query', 'cookies'], ['status', 'send', 'json', 'redirect']];
const refuse = (res, message, code) => {
  res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '10' });
  res.end(JSON.stringify({ success: false, message, code }));
};

export default async function handler(req, res) {
  [req, res].forEach((target, i) => HELPERS[i].forEach((name) => { if (Object.hasOwn(target, name)) delete target[name]; }));
  let parts;
  try { parts = await load(); } catch (err) {
    console.error('The app could not start. Check the environment variables of the project.', err);
    return refuse(res, 'The website is not set up completely. Its owner can see the reason in the Vercel logs.', 'NOT_CONFIGURED');
  }
  const isApi = req.url.startsWith('/api');
  try { await parts.ready(); } catch (err) {
    console.error('The database could not be prepared:', err.message);
    if (isApi) return refuse(res, 'The database cannot be reached. Try again in a minute.', 'DATABASE_DOWN');
  }
  if (isApi && !req.url.startsWith('/api/cron')) parts.runJobsSoon();
  return parts.app(req, res);
}
// Vercel treats an export with "listen" as a complete server and passes it the untouched request.
handler.listen = (...args) => http.createServer(handler).listen(...args);
