/* featureos:scheduled-reports-module@1.0.8 */

const TYPES = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
/** Saves bytes the page already holds and releases the temporary address afterwards. */
export function saveBase64(kind, { base64, filename }) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const href = URL.createObjectURL(new Blob([bytes], { type: TYPES[kind] }));
  const a = Object.assign(document.createElement('a'), { href, download: filename ?? `report.${kind}` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
