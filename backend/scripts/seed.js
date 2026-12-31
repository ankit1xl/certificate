// Creates the first super admin and the default certificate templates. Safe to run again.
import { connectDb, disconnectDb } from '../config/db.js';
import User from '../models/User.js';
import { ensureTemplates } from '../services/certificateService.js';
import { ROLES } from '../utils/constants.js';
import { email as emailSchema, password as passwordSchema } from '../validators/common.js';

const email = emailSchema.safeParse(process.env.SEED_ADMIN_EMAIL ?? '');
const password = passwordSchema.safeParse(process.env.SEED_ADMIN_PASSWORD ?? '');
if (!email.success || !password.success) {
  console.error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (10+ characters with a letter and a number) in backend/.env');
  process.exit(1);
}
await connectDb();
await ensureTemplates();
if (await User.exists({ email: email.data })) console.log(`${email.data} already exists, nothing changed.`);
else {
  await User.create({ name: process.env.SEED_ADMIN_NAME || 'Super Admin', email: email.data, role: ROLES.SUPER_ADMIN, passwordHash: await User.hashPassword(password.data) });
  console.log(`Super admin ${email.data} created.`);
}
await disconnectDb();
