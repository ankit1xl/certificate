import zlib from 'node:zlib';

const ENTRY = 0x02014b50;
const END = 0x06054b50;

/** Whether a zip file (such as .xlsx) unpacks to at most `limit` bytes. It really unpacks each part, because stated sizes can lie. */
export function unpacksWithin(buffer, limit) {
  try {
    let end = buffer.length - 22;
    while (end >= 0 && buffer.readUInt32LE(end) !== END) end -= 1;
    if (end < 0) return false;
    let at = buffer.readUInt32LE(end + 16);
    let left = limit;
    for (let n = buffer.readUInt16LE(end + 10); n > 0; n -= 1) {
      if (buffer.readUInt32LE(at) !== ENTRY) return false;
      const method = buffer.readUInt16LE(at + 10);
      const size = buffer.readUInt32LE(at + 20);
      const local = buffer.readUInt32LE(at + 42);
      const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
      const part = buffer.subarray(start, start + size);
      if (size) left -= method === 0 ? size : zlib.inflateRawSync(part, { maxOutputLength: Math.max(left, 1) }).length;
      if (left < 0) return false;
      at += 46 + buffer.readUInt16LE(at + 28) + buffer.readUInt16LE(at + 30) + buffer.readUInt16LE(at + 32);
    }
    return true;
  } catch { return false; } // too large, or not a readable zip
}
