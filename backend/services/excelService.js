import * as XLSX from 'xlsx';
import * as cpexcel from 'xlsx/dist/cpexcel.full.mjs';
import AppError from '../utils/AppError.js';
import { unpacksWithin } from '../utils/zipSize.js';

XLSX.set_cptable(cpexcel); // legacy .xls text encodings

export const TEMPLATE_COLUMNS = ['Student Name', 'Email', 'Phone', 'Course', 'Certificate Type'];
const FIELDS = { 'student name': 'name', email: 'email', phone: 'phone', course: 'course', 'certificate type': 'certificateType' };
export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const MAX_UNPACKED = 50 * 1024 * 1024;

/** CSV carries no encoding, so read it as UTF-8 and fall back to the Windows encoding older Excel versions save. */
function csvText(buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { return new TextDecoder('windows-1252').decode(buffer); }
}
const isBinaryBook = (b) => (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf);

/** Reads the first sheet into { rowNumber, name, email, phone, course, certificateType }. */
export function parseStudentSheet(buffer, maxRows) {
  const binary = isBinaryBook(buffer);
  if (buffer[0] === 0x50 && buffer[1] === 0x4b && !unpacksWithin(buffer, MAX_UNPACKED)) {
    throw new AppError(422, 'This file is too large once opened. Copy the student rows into a new file and retry.', { code: 'FILE_TOO_COMPLEX' });
  }
  let sheet;
  try {
    // The row cap limits the rows kept. The check above limits memory, because a small file can unpack to a huge one.
    const book = XLSX.read(binary ? buffer : csvText(buffer), { type: binary ? 'buffer' : 'string', dense: true, sheetRows: maxRows + 2, cellFormula: false, cellHTML: false, raw: true });
    sheet = book.Sheets[book.SheetNames[0]];
  } catch {
    throw new AppError(422, 'This file could not be read. Save it again as .xlsx or .csv and retry.', { code: 'UNREADABLE_FILE' });
  }
  const grid = sheet ? XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: true, raw: true }) : [];
  const header = (grid[0] ?? []).map((h) => FIELDS[String(h).trim().toLowerCase().replace(/\s+/g, ' ')]);
  const missing = Object.entries(FIELDS).filter(([, f]) => !header.includes(f)).map(([label]) => label);
  if (missing.length) {
    throw new AppError(422, `Missing columns: ${missing.join(', ')}. Use the downloadable template.`, { code: 'MISSING_COLUMNS', details: missing });
  }
  if (grid.length - 1 > maxRows) throw new AppError(422, `A file can have at most ${maxRows} rows. Split it into smaller files.`, { code: 'TOO_MANY_ROWS' });
  const rows = [];
  grid.slice(1).forEach((cells, i) => {
    const row = { rowNumber: i + 2 };
    // The error report marks cells that start like a formula with an apostrophe (safeCell). It goes again when the file comes back.
    header.forEach((field, col) => { if (field) row[field] = String(cells[col] ?? '').trim().replace(/^'(?=[=+\-@])/, '').replace(/\s+/g, ' ').slice(0, 300); });
    if (Object.values(FIELDS).some((f) => row[f])) rows.push(row);
  });
  if (!rows.length) throw new AppError(422, 'The file has no student rows', { code: 'EMPTY_FILE' });
  return rows;
}

// Spreadsheet programs run cells that start with these characters as formulas when opening CSV.
const safeCell = (v) => (v instanceof Date ? v.toISOString() : typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v ?? '');

/** columns: [{ label, value: (row) => any }] */
export function buildSheet(columns, rows, { format = 'xlsx', sheetName = 'Data' } = {}) {
  const sheet = XLSX.utils.aoa_to_sheet([columns.map((c) => c.label), ...rows.map((r) => columns.map((c) => safeCell(c.value(r))))]);
  sheet['!cols'] = columns.map((c) => ({ wch: Math.max(14, c.label.length + 2) }));
  if (format === 'csv') return Buffer.from(`\uFEFF${XLSX.utils.sheet_to_csv(sheet)}`, 'utf8');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName);
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx', compression: true });
}

export function buildTemplate(courses) {
  const book = XLSX.utils.book_new();
  const students = XLSX.utils.aoa_to_sheet([TEMPLATE_COLUMNS]);
  students['!cols'] = [24, 30, 18, 32, 20].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(book, students, 'Students');
  const help = XLSX.utils.aoa_to_sheet([
    ['How to fill in the Students sheet'],
    ['One row per student and certificate. Use the course code or the exact course title from this list.'],
    [],
    ['Course code', 'Course title', 'Certificate types you can enter'],
    ...courses.map((c) => [c.code, c.title, c.certificateTypes.join(', ')]),
  ]);
  help['!cols'] = [18, 40, 40].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(book, help, 'Courses');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}
