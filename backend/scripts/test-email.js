// Checks the mail settings and sends one test email: npm run email:test -- you@your-domain
import { z } from 'zod';
import env from '../config/env.js';
import { sendNow } from '../services/emailService.js';

const stop = (message) => { console.error(message); process.exit(1); };
const to = process.argv[2];
if (!z.email().safeParse(to).success) stop('Add the address to send to, for example: npm run email:test -- you@your-domain');
if (!env.SMTP_HOST) stop('SMTP_HOST is empty in backend/.env, so no email can be sent.');
const from = env.MAIL_FROM ?? env.SMTP_USER;
if (!from || /@example\.(com|org|net)\b/i.test(from)) stop('Set MAIL_FROM in backend/.env to an address your mail server may send from.');
if (env.SMTP_USER && !env.SMTP_PASS) stop('SMTP_PASS is empty in backend/.env.');

const text = 'Email is working. Students, partners and staff will now receive their messages.';
const { status, error } = await sendNow({ to, subject: 'Test email', text, html: `<p>${text}</p>` });
if (status !== 'sent') stop(`The mail server did not accept the email: ${error}`);
console.log(`The mail server accepted the email to ${to}. Check the inbox and the spam folder.`);
process.exit(0);
