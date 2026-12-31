import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import fs from 'node:fs';
import mongoose from 'mongoose';
import env from './config/env.js';
import { cron } from './controllers/cronController.js';
import { robots, sitemap } from './controllers/siteController.js';
import { webhook } from './controllers/paymentController.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import { apiLimiter } from './middleware/rateLimitMiddleware.js';
import { rejectOperators } from './middleware/validationMiddleware.js';
import adminRoutes from './routes/adminRoutes.js';
import authRoutes from './routes/authRoutes.js';
import certificateRoutes from './routes/certificateRoutes.js';
import docsRoutes from './routes/docsRoutes.js';
import exportRoutes from './routes/exportRoutes.js';
import headerRoutes from './routes/headerRoutes.js';
import partnerRoutes from './routes/partnerRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import scheduledReportRoutes, { publicReportRoutes } from './routes/scheduledReportRoutes.js';
import studentRoutes from './routes/studentRoutes.js';
import { servePage } from './utils/spa.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.TRUST_PROXY);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      'script-src': ["'self'", 'https://checkout.razorpay.com'], 'frame-src': ["'self'", 'blob:', 'https://api.razorpay.com', 'https://checkout.razorpay.com', 'https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://player.vimeo.com'],
      'connect-src': ["'self'", 'https://*.razorpay.com'], 'img-src': ["'self'", 'data:', 'blob:', 'https://*.razorpay.com'],
      'upgrade-insecure-requests': env.APP_URL.startsWith('https') ? [] : null,
    },
  },
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, // Razorpay opens bank pages in a popup
}));
app.use(cors({ origin: env.corsOrigins, credentials: true, exposedHeaders: ['Content-Disposition'] }));
app.use(compression());

// The signature covers the raw bytes, so this route must run before the JSON parser.
app.post('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), webhook);

app.use('/api', apiLimiter, express.json({ limit: '2mb' }), cookieParser(), rejectOperators);
app.get('/api/health', async (_req, res) => {
  // Ask the database itself: the connection can look open for a while after it is lost.
  const up = mongoose.connection.readyState === 1 && await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 3000 }).then(() => true, () => false);
  res.status(up ? 200 : 503).json({ success: up, data: { database: up ? 'connected' : 'disconnected' } });
});
app.get('/api/cron', cron);
app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/partners', partnerRoutes);
app.use('/api/certificates', certificateRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/exports', exportRoutes);
app.use('/api/scheduled-reports', scheduledReportRoutes);
app.use('/api/report-links', publicReportRoutes);
if (env.API_DOCS) app.use('/api', docsRoutes);
app.use('/api', publicRoutes);
app.use('/api', headerRoutes);
app.use('/api', notFoundHandler);

app.get('/robots.txt', robots);
app.get('/sitemap.xml', sitemap);

// On Vercel the static files are served without the app, which then only answers /api, /verify, /robots.txt and /sitemap.xml.
const hasSite = fs.existsSync(env.frontendDist);
if (hasSite) app.use(express.static(env.frontendDist, { index: false, maxAge: '1h' }));
if (hasSite || env.onVercel) app.get('/{*path}', servePage);
app.use(errorHandler);
export default app;
