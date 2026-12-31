// Names and measures for the certificate editor. The places themselves come from the server (backend/templates/certificates/elements.js).
export const PAGE = { W: 841.89, H: 595.28 };
export const NAMES = {
  logo: 'Logo', organization: 'Organization name', title: 'Title', titleLine: 'Line under the title', preamble: 'Opening line', studentName: 'Student name', nameLine: 'Line under the name', body: 'Course text',
  extra: 'Extra line', date: 'Date', signature: 'Signature', qr: 'QR code', certificateId: 'Certificate ID', verifyAddress: 'Verification address',
};
export const LAYOUTS = { classic: 'Classic frame', modern: 'Modern corners', ornate: 'Ornate guilloche', slim: 'Slim frame', band: 'Side band', hills: 'Hills', plain: 'Plain page', own: 'Own background' };

const tenth = (v) => Math.floor(v * 10 + 1e-6) / 10; // down, so rounding never leaves the page
const between = (v, min, max) => Math.min(Math.max(max, min), Math.max(min, v));
export const toMm = (points) => Math.round(points * 0.352778 * 10) / 10;
export const toPoints = (mm) => mm / 0.352778;

/** Every element with what was changed on it. Title and lines follow the two colours of the template until they get their own. */
export const merge = (standard, elements, { primaryColor, accentColor }) => Object.fromEntries(Object.entries(standard).map(([key, base]) => {
  const colour = { title: primaryColor, titleLine: accentColor, nameLine: accentColor }[key];
  return [key, { ...base, ...(colour && { color: colour }), ...elements[key] }];
}));
export const heightOf = (e) => ({ text: () => e.size * 1.3 * e.lines, line: () => e.size, block: () => e.height, image: () => e.w * e.ratio, qr: () => e.w })[e.kind]();

/** Keeps an element on the page; near the middle it snaps there. */
export function moved(e, x, y, snap = true) {
  const middle = (PAGE.W - e.w) / 2;
  const left = snap && Math.abs(x - middle) < 5 ? middle : tenth(between(x, 0, PAGE.W - e.w));
  return { x: left, y: tenth(between(y, 0, PAGE.H - Math.max(heightOf(e), 5))) };
}
export const isCentred = (e) => Math.abs(e.x + e.w / 2 - PAGE.W / 2) < 0.3;
export function resized(e, w, min = 20) {
  const tallest = e.kind === 'qr' || e.kind === 'image' ? (PAGE.H - e.y) / e.ratio : Infinity;
  return { w: tenth(between(w, min, Math.min(PAGE.W - e.x, tallest))) };
}
