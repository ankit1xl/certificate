import multer from 'multer';
import path from 'node:path';
import env from '../config/env.js';
import AppError from '../utils/AppError.js';
import { noted } from '../utils/noted.js';

const single = (extensions, maxMb) => {
  const read = multer({
    storage: multer.memoryStorage(), limits: { fileSize: maxMb * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => (extensions.includes(path.extname(file.originalname).toLowerCase())
      ? cb(null, true) : cb(new AppError(415, `Only ${extensions.join(', ')} files are accepted`, { code: 'FILE_TYPE' }))),
  }).single('file');
  return noted((req, res, next) => read(req, res, (err) => next(err?.code === 'LIMIT_FILE_SIZE' ? new AppError(413, `The file is too large. The limit is ${maxMb} MB.`, { code: err.code }) : err)), { upload: { files: ['file'], required: ['file'], extensions, maxMb } });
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
const kindOf = (b) => (starts(b, 0x25, 0x50, 0x44, 0x46) ? { ext: 'pdf', type: 'application/pdf' } : starts(b, 0x89, 0x50, 0x4e, 0x47) ? { ext: 'png', type: 'image/png' } : starts(b, 0xff, 0xd8, 0xff) ? { ext: 'jpg', type: 'image/jpeg' } : null);
const PAPERS = ['.pdf', '.png', '.jpg', '.jpeg'];
export const documentUpload = [single(PAPERS, env.MAX_UPLOAD_MB), check(({ buffer: b }) => kindOf(b), 'Upload a PDF, PNG or JPEG file'), (req, _res, next) => { req.file.kind = kindOf(req.file.buffer); next(); }];

/** Several named papers with the text fields of a form. Afterwards req.documents is { name: file }. The limit counts for all files together. */
export const documentsUpload = (keys) => {
  const max = env.MAX_UPLOAD_MB * 1024 * 1024;
  const tooLarge = () => new AppError(413, `The documents are too large. Together they can have at most ${env.MAX_UPLOAD_MB} MB.`, { code: 'LIMIT_FILE_SIZE' });
  const read = multer({ storage: multer.memoryStorage(), limits: { fileSize: max, files: keys.length, fields: 30, fieldSize: 10_000 } }).fields(keys.map((name) => ({ name, maxCount: 1 })));
  return noted((req, res, next) => {
    read(req, res, (err) => {
      if (err) return next(err.code === 'LIMIT_FILE_SIZE' ? tooLarge() : err instanceof multer.MulterError ? new AppError(422, 'The form could not be read. Reload the page and try again.', { code: err.code }) : err);
      const files = Object.entries(req.files ?? {}).map(([key, [file]]) => [key, file]);
      if (files.reduce((sum, [, f]) => sum + f.size, 0) > max) return next(tooLarge());
      const wrong = files.filter(([, f]) => !kindOf(f.buffer));
      if (wrong.length) return next(new AppError(415, 'Upload PDF, PNG or JPEG files', { code: 'FILE_TYPE', details: Object.fromEntries(wrong.map(([key]) => [key, 'Upload a PDF, PNG or JPEG file'])) }));
      for (const [, f] of files) { f.kind = kindOf(f.buffer); f.originalname = path.basename(Buffer.from(f.originalname, 'latin1').toString('utf8')).slice(0, 255); }
      req.documents = Object.fromEntries(files);
      return next();
    });
  }, { upload: { files: keys, required: [], extensions: PAPERS, maxMb: env.MAX_UPLOAD_MB } });
};
const isPicture = (b) => starts(b, 0x89, 0x50, 0x4e, 0x47) || starts(b, 0xff, 0xd8, 0xff);
export const imageUpload = [single(['.png', '.jpg', '.jpeg'], 2), check(({ buffer: b }) => isPicture(b), 'Upload a PNG or JPEG image')];
// No SVG: it can carry scripts.
export const iconUpload = [single(['.png', '.jpg', '.jpeg', '.ico'], 1), check(({ buffer: b }) => isPicture(b) || starts(b, 0, 0, 1, 0), 'Upload a PNG, JPEG or ICO image')];
