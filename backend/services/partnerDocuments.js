import crypto from 'node:crypto';
import env from '../config/env.js';
import AppError, { notFound } from '../utils/AppError.js';
import { readFile, removeFile, saveFile } from './storageService.js';

// Which papers prove that an organization exists, by country. Add or correct a country here; the form and the staff pages follow.
// Every country has the same three places: registration (always needed), tax and other.
const CODES = 'AD AE AF AG AI AL AM AO AR AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GI GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VN VU WS XK YE ZA ZM ZW'.split(' ');
const names = new Intl.DisplayNames('en', { type: 'region' });
export const COUNTRIES = CODES.map((code) => ({ code, name: names.of(code) })).sort((a, b) => a.name.localeCompare(b.name, 'en'));
export const countryName = (code) => (code ? names.of(code) : undefined);

const must = (label, hint) => ({ label, hint, required: true });
const may = (label, hint) => ({ label, hint, required: false });
const GENERAL = {
  registration: must('Proof of registration', 'The official document that shows your organization is registered, for example a company, school or charity registration.'),
  tax: may('Tax registration', 'A document that shows your tax number, if your organization has one.'),
  other: may('Another supporting document', 'For example a licence, an accreditation or a letter of authorisation.'),
};
const BY_COUNTRY = {
  IN: { registration: must('Proof of registration', 'Certificate of Incorporation, Udyam, Shop and Establishment, or trust, society or school registration.'), tax: must('Business PAN card', 'The PAN card of the organization, or of the owner for a sole proprietorship.'), other: may('GST registration certificate', 'Form GST REG-06, if you are registered for GST.') },
  US: { registration: must('Articles of Incorporation or Organization', 'As filed with your state. A sole proprietor can send the business licence.'), tax: must('EIN confirmation letter', 'IRS letter CP 575 or 147C.') },
  GB: { registration: must('Certificate of Incorporation', 'From Companies House, or your charity registration. A sole trader can send proof of registration with HMRC.'), tax: may('VAT registration certificate', 'If you are registered for VAT.') },
  CA: { registration: must('Certificate of Incorporation or business registration', 'Federal or provincial.'), tax: may('Business Number confirmation', 'The letter from the Canada Revenue Agency.') },
  AU: { registration: must('Certificate of Registration', 'From ASIC, for a company or a business name.'), tax: must('ABN record', 'The ABN details from the Australian Business Register.') },
  NZ: { registration: must('Certificate of Incorporation', 'From the Companies Office, or your charity registration.'), tax: may('GST registration', 'If you are registered for GST.') },
  AE: { registration: must('Trade licence', 'A valid licence from the mainland or free zone authority.'), tax: may('VAT registration certificate', 'The certificate with your TRN, if you are registered for VAT.') },
  SA: { registration: must('Commercial Registration certificate', 'The certificate with your CR number.'), tax: may('VAT registration certificate', 'If you are registered for VAT.') },
  QA: { registration: must('Commercial Registration', 'A valid extract with your CR number.'), tax: may('Tax card', 'If your organization has one.'), other: may('Trade licence', 'From the municipality, if it applies.') },
  SG: { registration: must('ACRA business profile', 'A recent BizFile extract with your UEN.'), tax: may('GST registration', 'If you are registered for GST.') },
  MY: { registration: must('SSM registration certificate', 'From the Companies Commission of Malaysia.'), tax: may('Tax registration', 'A document that shows your tax identification number.') },
  PH: { registration: must('SEC or DTI registration', 'SEC for a corporation or partnership, DTI for a sole proprietorship.'), tax: must('BIR Certificate of Registration', 'BIR Form 2303.') },
  BD: { registration: must('Trade licence or Certificate of Incorporation', 'A valid trade licence, or the certificate from RJSC.'), tax: must('TIN certificate', 'The e-TIN certificate of the organization.') },
  NP: { registration: must('Company registration certificate', 'From the Office of the Company Registrar or the responsible authority.'), tax: must('PAN or VAT certificate', 'From the Inland Revenue Department.') },
  LK: { registration: must('Business registration certificate', 'Or the Certificate of Incorporation of a company.'), tax: may('TIN certificate', 'From the Inland Revenue Department.') },
  PK: { registration: must('Certificate of Incorporation or firm registration', 'From SECP or the Registrar of Firms.'), tax: must('NTN certificate', 'From the Federal Board of Revenue.') },
  KE: { registration: must('Certificate of Incorporation or business name registration', 'From the Business Registration Service.'), tax: must('KRA PIN certificate', 'The PIN certificate of the organization.') },
  NG: { registration: must('CAC certificate', 'From the Corporate Affairs Commission.'), tax: must('TIN certificate', 'The tax identification document of the organization.') },
  ZA: { registration: must('CIPC registration certificate', 'The company registration document from CIPC, or your non-profit registration.'), tax: may('Tax registration', 'The SARS document that shows your tax number.') },
  DE: { registration: must('Commercial register extract or trade registration', 'Handelsregisterauszug, Gewerbeanmeldung or Vereinsregisterauszug.'), tax: may('VAT number confirmation', 'If your organization has a VAT number.') },
  FR: { registration: must('Kbis extract', 'A recent extract, or the official declaration of an association.'), tax: may('VAT number confirmation', 'If your organization has a VAT number.') },
};
export const DOCUMENT_KEYS = Object.keys(GENERAL);
export const documentsFor = (country) => DOCUMENT_KEYS.map((key) => ({ key, ...(BY_COUNTRY[country]?.[key] ?? GENERAL[key]) }));
/** What the registration form needs. `maxMb` is for all files together, because they travel in one request. */
export const documentRules = () => ({ countries: COUNTRIES, general: documentsFor(), byCountry: Object.fromEntries(Object.keys(BY_COUNTRY).map((c) => [c, documentsFor(c)])), maxMb: env.MAX_UPLOAD_MB });

async function store(key, file) {
  const storageKey = await saveFile(`partner-documents/${crypto.randomUUID()}.${file.kind.ext}`, file.buffer);
  return { key, originalName: file.originalname, contentType: file.kind.type, size: file.size, storageKey, uploadedAt: new Date() };
}
const drop = (documents) => Promise.all(documents.map((d) => removeFile(d.storageKey).catch((err) => console.error('A partner document could not be removed:', err.message))));

/** Keeps the files, then runs `save(documents)`. If that fails, the files go again. */
export async function withDocuments(country, files, save) {
  const missing = documentsFor(country).filter((d) => d.required && !files[d.key]);
  if (missing.length) throw new AppError(422, 'Add the documents that are marked as needed', { code: 'DOCUMENT_MISSING', details: Object.fromEntries(missing.map((d) => [d.key, `Add this document: ${d.label}`])) });
  const documents = [];
  try {
    for (const key of DOCUMENT_KEYS) if (files[key]) documents.push(await store(key, files[key]));
    return await save(documents);
  } catch (err) {
    await drop(documents);
    throw err;
  }
}
export async function replaceDocument(partner, key, file) {
  const next = await store(key, file);
  const old = partner.documents.filter((d) => d.key === key).map((d) => d.toObject());
  partner.documents = [...partner.documents.filter((d) => d.key !== key), next];
  try { await partner.save(); } catch (err) { await drop([next]); throw err; }
  await drop(old);
}
const EXT = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' };
export async function openDocument(partner, key) {
  const found = partner.documents.find((d) => d.key === key);
  const buffer = found && await readFile(found.storageKey);
  if (!buffer) throw notFound('Document');
  return { buffer, type: found.contentType, filename: `${partner.organizationName}-${key}.${EXT[found.contentType]}` };
}
