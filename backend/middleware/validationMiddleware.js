import AppError from '../utils/AppError.js';
import { noted } from '../utils/noted.js';

/** Parses body/query/params with Zod. Handlers read only req.valid, never raw input. */
export const validate = (schemas) => noted((req, _res, next) => {
  const details = {}; const valid = {};
  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part] ?? {});
    if (result.success) valid[part] = result.data;
    else for (const i of result.error.issues) details[i.path.join('.') || part] ??= i.message;
  }
  if (Object.keys(details).length) throw new AppError(422, Object.values(details)[0], { code: 'VALIDATION', details });
  req.valid = { ...req.valid, ...valid };
  next();
}, { schemas });

const unsafe = (v) => v !== null && typeof v === 'object'
  && Object.entries(v).some(([k, x]) => k.startsWith('$') || k === '__proto__' || unsafe(x));
/** Second line of defence behind Zod: refuse MongoDB operators anywhere in the input. */
export function rejectOperators(req, _res, next) {
  if (unsafe(req.body) || unsafe(req.query)) throw new AppError(400, 'The request contains invalid field names');
  next();
}
