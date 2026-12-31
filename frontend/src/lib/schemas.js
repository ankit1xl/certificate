import { z } from 'zod';

export const text = (label, max = 200) => z.string().trim().min(1, `${label} is required`).max(max, `${label} can have at most ${max} characters`);
export const optional = (max = 400) => z.string().trim().max(max, `Use at most ${max} characters`);
export const email = z.string().trim().pipe(z.email('Enter a valid email address'));
export const phone = z.string().trim().regex(/^\+?[\d\s()-]{7,20}$/, 'Enter a valid phone number');
export const optPhone = z.union([z.literal(''), phone]);
export const gst = z.union([z.literal(''), z.string().trim().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/i, 'Enter a valid 15-character GST number')]);
export const password = z.string().min(10, 'Use at least 10 characters').max(72, 'Use at most 72 characters').refine((v) => /[a-z]/i.test(v) && /\d/.test(v), 'Include at least one letter and one number');
export const numeric = (label, min = 0, max = 1e7) => z.coerce.number({ error: `${label} must be a number` }).min(min, `${label} must be at least ${min}`).max(max, `${label} can be at most ${max}`);
export const whole = (label, min, max) => numeric(label, min, max).int(`${label} must be a whole number`);
