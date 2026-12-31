// featureos:export-anywhere@1.0.1
import zlib from 'node:zlib';
import ZipStream from 'zip-stream';

/** entries: [{ path, buffer }] -> one flat .zip. A fixed entry date keeps repeated exports identical. */
export async function zipEntries(entries, date) {
  const zip = new ZipStream({ zlib: { level: 6 } });
  const chunks = [];
  const done = new Promise((resolve, reject) => { zip.on('data', (c) => chunks.push(c)); zip.on('end', () => resolve(Buffer.concat(chunks))); zip.on('error', reject); });
  for (const { path, buffer } of entries) await new Promise((resolve, reject) => { zip.entry(buffer, { name: path, date }, (err) => (err ? reject(err) : resolve())); });
  zip.finalize();
  return done;
}

function directory(buffer) {
  let end = buffer.length - 22;
  while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('Not a zip archive');
  const list = [];
  let at = buffer.readUInt32LE(end + 16);
  for (let i = buffer.readUInt16LE(end + 10); i > 0; i -= 1) {
    const [name, extra, comment] = [28, 30, 32].map((o) => buffer.readUInt16LE(at + o));
    list.push({ at, path: buffer.toString('utf8', at + 46, at + 46 + name), method: buffer.readUInt16LE(at + 10), packed: buffer.readUInt32LE(at + 20), size: buffer.readUInt32LE(at + 24), local: buffer.readUInt32LE(at + 42) });
    at += 46 + name + extra + comment;
  }
  return list;
}
/** Reads an archive back: [{ path, size, buffer }] */
export function readZip(buffer) {
  return directory(buffer).map(({ path, method, packed, size, local }) => {
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const data = buffer.subarray(start, start + packed);
    return { path, size, buffer: method === 0 ? data : zlib.inflateRawSync(data) };
  });
}
/** Excel files are zips that record the time they were written. Fixing it makes the same data produce the same bytes. */
export function fixZipDates(buffer) {
  const [time, date] = [0, (1 << 5) | 1]; // 1 January 1980
  for (const { at, local } of directory(buffer)) {
    buffer.writeUInt16LE(time, at + 12); buffer.writeUInt16LE(date, at + 14);
    buffer.writeUInt16LE(time, local + 10); buffer.writeUInt16LE(date, local + 12);
  }
  return buffer;
}
