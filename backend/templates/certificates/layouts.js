// Border artwork for each layout. All coordinates assume A4 landscape in points (841.89 x 595.28).
const rect = (doc, inset, W, H) => doc.rect(inset, inset, W - inset * 2, H - inset * 2);

function classic(doc, { W, H, primary, accent }) {
  rect(doc, 20, W, H).lineWidth(5).stroke(primary);
  rect(doc, 30, W, H).lineWidth(1).stroke(accent);
  const s = 34;
  for (const [x, y, dx, dy] of [[38, 38, 1, 1], [W - 38, 38, -1, 1], [38, H - 38, 1, -1], [W - 38, H - 38, -1, -1]]) {
    doc.moveTo(x, y + s * dy).lineTo(x, y).lineTo(x + s * dx, y).lineWidth(2.5).stroke(accent);
    doc.moveTo(x + 7 * dx, y + s * dy).lineTo(x + 7 * dx, y + 7 * dy).lineTo(x + s * dx, y + 7 * dy).lineWidth(0.8).stroke(accent);
  }
}
function modern(doc, { W, H, primary, accent }) {
  doc.rect(0, 0, W, 16).fill(primary);
  doc.rect(0, H - 16, W, 16).fill(primary);
  doc.polygon([0, 16], [150, 16], [0, 166]).fill(primary);
  doc.polygon([150, 16], [176, 16], [0, 192], [0, 166]).fill(accent);
  doc.polygon([W, H - 16], [W - 150, H - 16], [W, H - 166]).fill(primary);
  doc.polygon([W - 150, H - 16], [W - 176, H - 16], [W, H - 192], [W, H - 166]).fill(accent);
}
function ornate(doc, { W, H, primary, accent }) {
  rect(doc, 16, W, H).lineWidth(9).stroke(primary);
  rect(doc, 25, W, H).lineWidth(2).stroke(accent);
  // Guilloche band: overlapping circles along the inner frame.
  const inset = 38; const r = 6; const w = W - inset * 2; const h = H - inset * 2;
  const nx = Math.round(w / 9); const ny = Math.round(h / 9);
  doc.lineWidth(0.6);
  for (let i = 0; i <= nx; i += 1) { const x = inset + (w * i) / nx; doc.circle(x, inset, r).circle(x, H - inset, r); }
  for (let i = 1; i < ny; i += 1) { const y = inset + (h * i) / ny; doc.circle(inset, y, r).circle(W - inset, y, r); }
  doc.stroke(accent);
  rect(doc, 50, W, H).lineWidth(1).stroke(accent);
}
export default { classic, modern, ornate };
