import PDFDocument from 'pdfkit';
import layouts from '../templates/certificates/layouts.js';
import { fontOf, INK, MUTED, PAGE, placed } from '../templates/certificates/elements.js';
import { drawFitted } from './certificateText.js';
import { certificateQr, verificationUrl } from './qrService.js';
import { readFile } from './storageService.js';

const fill = (text, values) => text.replace(/\{\{(\w+)\}\}/g, (m, key) => values[key] ?? m);
const picture = (key) => (key ? readFile(key) : null);

/** design: a template with the logo settings, as kept with every issued certificate (services/certificateService.js). */
export async function renderCertificate(cert, design) {
  const [qr, logo, signature, background] = await Promise.all([
    certificateQr(cert.certificateId), picture(design.logoKey), picture(design.signatureKey), design.layout === 'own' ? picture(design.backgroundKey) : null,
  ]);
  const doc = new PDFDocument({
    size: 'A4', layout: 'landscape', margin: 0,
    info: { Title: `${design.title} - ${cert.courseName}`, Author: cert.organizationName, Subject: cert.certificateId },
  });
  const chunks = [];
  const done = new Promise((resolve, reject) => { doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });

  const { W, H } = PAGE;
  if (design.paperColor && design.paperColor !== '#ffffff') doc.rect(0, 0, W, H).fill(design.paperColor);
  layouts[design.layout](doc, { W, H, primary: design.primaryColor, accent: design.accentColor, background });

  const values = { courseName: cert.courseName, studentName: cert.studentName, organizationName: cert.organizationName, certificateId: cert.certificateId };
  const line = (text, y, options) => drawFitted(doc, text, { y, ...options });
  const write = (text) => (e) => { if (text) line(text, e.y, { font: fontOf(e), size: e.size, color: e.color, x: e.x, width: e.w, align: e.align, maxLines: e.lines }); };
  const rule = (e) => doc.moveTo(e.x, e.y).lineTo(e.x + e.w, e.y).lineWidth(e.size).stroke(e.color);
  const draw = {
    logo: (e) => { if (logo) doc.image(logo, e.x, e.y, { fit: [e.w, e.w * e.ratio], align: 'center', valign: 'center' }); },
    organization: write(cert.organizationName), title: write(design.title), titleLine: rule, preamble: write(design.preamble),
    studentName: write(cert.studentName), nameLine: rule, body: write(fill(design.body, values)), extra: write(fill(design.extra ?? '', values)),
    date(e) {
      const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'Asia/Kolkata' }).format(cert.issueDate);
      line(date, e.y, { font: 'Helvetica-Bold', size: 12, color: e.color ?? INK, x: e.x, width: e.w });
      doc.moveTo(e.x, e.y + 20).lineTo(e.x + e.w, e.y + 20).lineWidth(0.8).stroke(MUTED);
      line('Date of issue', e.y + 27, { font: 'Helvetica', size: 10, color: MUTED, x: e.x, width: e.w });
    },
    signature(e) {
      if (signature) doc.image(signature, e.x + 25, e.y, { fit: [Math.max(20, e.w - 50), 50], align: 'center', valign: 'bottom' });
      doc.moveTo(e.x, e.y + 56).lineTo(e.x + e.w, e.y + 56).lineWidth(0.8).stroke(MUTED);
      line(design.signatoryName || 'Authorized signatory', e.y + 63, { font: 'Helvetica-Bold', size: 10, color: e.color ?? INK, x: e.x, width: e.w });
      if (design.signatoryTitle) line(design.signatoryTitle, e.y + 77, { font: 'Helvetica', size: 9, color: MUTED, x: e.x, width: e.w });
    },
    certificateId: write(cert.certificateId), verifyAddress: write(`Verify at ${verificationUrl(cert.certificateId)}`),
    // Last and on white, so nothing can lie over it and it can always be scanned.
    qr(e) { doc.rect(e.x - 4, e.y - 4, e.w + 8, e.w + 8).fill('#ffffff'); doc.image(qr, e.x, e.y, { width: e.w }); },
  };
  for (const [key, e] of Object.entries(placed(design, { hasLogo: Boolean(logo), logoScale: design.logoScale }))) if (!e.hidden) draw[key](e);
  doc.end();
  return done;
}
