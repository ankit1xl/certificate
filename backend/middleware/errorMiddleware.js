import multer from 'multer';
import env from '../config/env.js';
import AppError, { isDuplicateKey } from '../utils/AppError.js';

export const notFoundHandler = (req) => { throw new AppError(404, `No route for ${req.method} ${req.path}`, { code: 'NOT_FOUND' }); };

function normalize(err) {
  if (err instanceof AppError) return err;
  if (err instanceof multer.MulterError) return new AppError(413, err.code === 'LIMIT_FILE_SIZE' ? 'The file is too large' : 'The upload is not valid', { code: err.code });
  if (err.name === 'ValidationError') return new AppError(422, Object.values(err.errors)[0]?.message ?? 'Invalid data', { code: 'VALIDATION' });
  if (err.name === 'CastError') return new AppError(400, 'Invalid identifier', { code: 'BAD_ID' });
  if (err.name === 'VersionError') return new AppError(409, 'This was changed at the same moment. Try again.', { code: 'BUSY' });
  if (isDuplicateKey(err)) return new AppError(409, `This ${Object.keys(err.keyPattern ?? { record: 1 })[0]} is already in use`, { code: 'DUPLICATE' });
  if (err.type === 'entity.parse.failed') return new AppError(400, 'The request body is not valid JSON');
  if (err.type === 'entity.too.large') return new AppError(413, 'The request is too large');
  return null;
}
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  const known = normalize(err);
  if (!known) console.error(`${req.method} ${req.path}`, err);
  const { status, message, code, details } = known ?? new AppError(500, 'Something went wrong on our side. Try again.', { code: 'INTERNAL' });
  if (res.headersSent) return res.destroy();
  return res.status(status).json({ success: false, message, code, details, ...(!known && !env.isProd && { debug: err.message }) });
}
