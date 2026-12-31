import multer from 'multer';
import path from 'node:path';
import env from '../config/env.js';
import AppError from '../utils/AppError.js';

const single = (extensions, maxMb) => {
  const read = multer({
    storage: multer.memoryStorage(), limits: { fileSize: maxMb * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => (extensions.includes(path.extname(file.originalname).toLowerCase())
      ? cb(null, true) : cb(new AppError(415, `Only ${extensions.join(', ')} files are accepted`, { code: 'FILE_TYPE' }))),
  }).single('file');
  return (req, res, next) => read(req, res, (err) => next(err?.code === 'LIMIT_FILE_SIZE' ? new AppError(413, `The file is too large. The limit is ${maxMb} MB.`, { code: err.code }) : err));
};

const starts = (b, ...bytes) => bytes.every((v, i) => b[i] === v);
const check = (test, message) => (req, _res, next) => {
  if (!req.file) throw new AppError(422, 'Choose a file to upload', { code: 'NO_FILE' });
  // The name can lie, so look at the first bytes too.
  if (!test(req.file)) throw new AppError(415, message, { code: 'FILE_TYPE' });
  req.file.originalname = path.basename(Buffer.from(req.file.originalname, 'latin1').toString('utf8')).slice(0, 255);
  next();
};
export const spreadsheetUpload = [single(['.xlsx', '.xls', '.csv'], env.MAX_UPLOAD_MB), check(({ buffer: b, originalname }) => {
  const ext = path.extname(originalname).toLowerCase();
  if (ext === '.xlsx') return starts(b, 0x50, 0x4b);
  if (ext === '.xls') return starts(b, 0xd0, 0xcf, 0x11, 0xe0);
  return !b.subarray(0, 8000).includes(0);
}, 'The file content does not match its type. Save it again as .xlsx or .csv.')];
const isPicture = (b) => starts(b, 0x89, 0x50, 0x4e, 0x47) || starts(b, 0xff, 0xd8, 0xff);
export const imageUpload = [single(['.png', '.jpg', '.jpeg'], 2), check(({ buffer: b }) => isPicture(b), 'Upload a PNG or JPEG image')];
// No SVG: it can carry scripts.
export const iconUpload = [single(['.png', '.jpg', '.jpeg', '.ico'], 1), check(({ buffer: b }) => isPicture(b) || starts(b, 0, 0, 1, 0), 'Upload a PNG, JPEG or ICO image')];
