import PDFDocument from 'pdfkit';
import layouts from '../templates/certificates/layouts.js';
import { drawCentered } from './certificateText.js';
import { certificateQr, verificationUrl } from './qrService.js';
import { readFile } from './storageService.js';

const INK = '#22303c';
const MUTED = '#5c6b78';
const fill = (text, values) => text.replace(/\{\{(\w+)\}\}/g, (m, key) => values[key] ?? m);

export async function renderCertificate(cert, template, { logoKey, logoScale = 100 } = {}) {
  const [qr, logo, signature] = await Promise.all([
    certificateQr(cert.certificateId), logoKey && readFile(logoKey), template.signatureKey && readFile(template.signatureKey),
  ]);
  const doc = new PDFDocument({
    size: 'A4', layout: 'landscape', margin: 0,
    info: { Title: `${template.title} - ${cert.courseName}`, Author: cert.organizationName, Subject: cert.certificateId },
  });
  const chunks = [];
  const done = new Promise((resolve, reject) => { doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });

  const { width: W, height: H } = doc.page;
  const primary = template.primaryColor; const accent = template.accentColor;
  layouts[template.layout](doc, { W, H, primary, accent });

  const x = 110; const width = W - x * 2;
  // A logo above the normal size pushes the text down. There is room for 21 points before the longest text meets the QR code.
  const logoW = 180 * logoScale / 100; const logoH = 52 * logoScale / 100;
  const down = logo ? Math.max(0, logoH - 52) : 0;
  if (logo) doc.image(logo, W / 2 - logoW / 2, 110 + down - logoH, { fit: [logoW, logoH], align: 'center', valign: 'center' });
  const line = (text, y, options) => drawCentered(doc, text, { x, y, width, ...options });
  line(cert.organizationName, logo ? 116 + down : 84, { font: 'Helvetica-Bold', size: 13, color: MUTED });
  line(template.title, 144 + down, { font: 'Times-Bold', size: 38, color: primary });
  doc.moveTo(W / 2 - 55, 194 + down).lineTo(W / 2 + 55, 194 + down).lineWidth(2).stroke(accent);
  line(template.preamble, 212 + down, { font: 'Times-Italic', size: 16, color: MUTED });
  line(cert.studentName, 244 + down, { font: 'Times-BoldItalic', size: 42, color: INK });
  doc.moveTo(W / 2 - 190, 298 + down).lineTo(W / 2 + 190, 298 + down).lineWidth(0.8).stroke(accent);
  line(fill(template.body, { courseName: cert.courseName, studentName: cert.studentName, organizationName: cert.organizationName }), 314 + down, { font: 'Times-Roman', size: 17, color: INK, x: x + 20, width: width - 40, maxLines: 3 });

  // Footer: issue date | QR | signature
  const lineY = 474; const colW = 190; const left = 100; const right = W - left - colW;
  const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'Asia/Kolkata' }).format(cert.issueDate);
  doc.font('Helvetica-Bold').fontSize(12).fillColor(INK).text(date, left, lineY - 20, { width: colW, align: 'center' });
  if (signature) doc.image(signature, right + 25, lineY - 56, { fit: [colW - 50, 50], align: 'center', valign: 'bottom' });
  for (const cx of [left, right]) doc.moveTo(cx, lineY).lineTo(cx + colW, lineY).lineWidth(0.8).stroke(MUTED);
  doc.font('Helvetica').fontSize(10).fillColor(MUTED).text('Date of issue', left, lineY + 7, { width: colW, align: 'center' });
  line(template.signatoryName || 'Authorized signatory', lineY + 7, { font: 'Helvetica-Bold', size: 10, color: INK, x: right, width: colW });
  if (template.signatoryTitle) line(template.signatoryTitle, lineY + 21, { font: 'Helvetica', size: 9, color: MUTED, x: right, width: colW });
  const q = 88;
  doc.rect(W / 2 - q / 2 - 4, 402 - 4, q + 8, q + 8).fill('#ffffff');
  doc.image(qr, W / 2 - q / 2, 402, { width: q });
  doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(cert.certificateId, W / 2 - 120, 498, { width: 240, align: 'center' });
  doc.font('Helvetica').fontSize(7.5).fillColor(MUTED).text(`Verify at ${verificationUrl(cert.certificateId)}`, W / 2 - 170, 513, { width: 340, align: 'center' });
  doc.end();
  return done;
}
