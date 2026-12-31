// Everything printed on a certificate, where it stands unless staff moved it, and what may be changed.
// Points on an A4 page on its side; x and y are the top left corner of the element.
export const PAGE = { W: 841.89, H: 595.28 };
const MIDDLE = PAGE.W / 2;
export const INK = '#22303c';
export const MUTED = '#5c6b78';
const centred = (w, rest) => ({ x: MIDDLE - w / 2, w, ...rest });
const text = (rest) => ({ kind: 'text', lines: 1, align: 'center', font: 'serif', bold: false, italic: false, ...rest });

/** Without these a certificate could not be checked, so they can be moved but not hidden. */
export const REQUIRED = ['studentName', 'body', 'qr', 'certificateId'];
export const QR_MIN = 64; // about 22 mm: smaller ones are hard to scan from paper

/** The standard places. A logo above the normal size pushes the text down; there is room for 21 points before the longest text meets the QR code. */
export function standard({ primaryColor, accentColor }, { hasLogo = false, logoScale = 100 } = {}) {
  const logoW = 180 * logoScale / 100; const logoH = 52 * logoScale / 100;
  const down = hasLogo ? Math.max(0, logoH - 52) : 0;
  return {
    logo: { kind: 'image', ratio: 52 / 180, ...centred(logoW, { y: 110 + down - logoH }) },
    organization: text({ x: 110, w: PAGE.W - 220, y: hasLogo ? 116 + down : 84, size: 13, color: MUTED, font: 'sans', bold: true }),
    title: text({ x: 110, w: PAGE.W - 220, y: 144 + down, size: 38, color: primaryColor, bold: true }),
    titleLine: { kind: 'line', ...centred(110, { y: 194 + down, size: 2, color: accentColor }) },
    preamble: text({ x: 110, w: PAGE.W - 220, y: 212 + down, size: 16, color: MUTED, italic: true }),
    studentName: text({ x: 110, w: PAGE.W - 220, y: 244 + down, size: 42, color: INK, bold: true, italic: true }),
    nameLine: { kind: 'line', ...centred(380, { y: 298 + down, size: 0.8, color: accentColor }) },
    body: text({ x: 130, w: PAGE.W - 260, y: 314 + down, size: 17, color: INK, lines: 3 }),
    extra: text({ x: 130, w: PAGE.W - 260, y: 374, size: 11, color: MUTED, font: 'sans' }),
    date: { kind: 'block', height: 42, x: 100, y: 454, w: 190 },
    signature: { kind: 'block', height: 90, x: PAGE.W - 290, y: 418, w: 190 },
    certificateId: text({ ...centred(240, { y: 498 }), size: 10, color: INK, font: 'sans', bold: true }),
    verifyAddress: text({ ...centred(340, { y: 513 }), size: 7.5, color: MUTED, font: 'sans' }),
    qr: { kind: 'qr', ratio: 1, ...centred(88, { y: 402 }) },
  };
}
export const KEYS = Object.keys(standard({}));

/** The standard places with what staff changed on this template. */
export const placed = (template, logo) => Object.fromEntries(Object.entries(standard(template, logo)).map(([key, base]) => [key, { ...base, ...template.elements?.[key] }]));

const FONTS = { serif: ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'], sans: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'] };
export const fontOf = ({ font, bold, italic }) => FONTS[font][(bold ? 1 : 0) + (italic ? 2 : 0)];
