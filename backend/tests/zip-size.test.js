import assert from 'node:assert/strict';
import { test } from 'node:test';
import zlib from 'node:zlib';
import * as XLSX from 'xlsx';
import { unpacksWithin } from '../utils/zipSize.js';

/** A zip holding one compressed file. */
function zipOf(name, data) {
  const packed = zlib.deflateRawSync(data);
  const common = Buffer.alloc(26); // version, flags, method, time, date, crc, sizes, name and extra lengths
  common.writeUInt16LE(20, 0); common.writeUInt16LE(8, 4); common.writeUInt32LE(packed.length, 14); common.writeUInt32LE(data.length, 18); common.writeUInt16LE(name.length, 22);
  const local = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), common, Buffer.from(name), packed]);
  const entry = Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), common, Buffer.alloc(14), Buffer.from(name)]);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(entry.length, 12); end.writeUInt32LE(local.length, 16);
  return Buffer.concat([local, entry, end]);
}

test('a small file that unpacks to a huge one is refused, a normal workbook is not', () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(Array.from({ length: 5000 }, (_, i) => [`Student ${i}`, `s${i}@example.test`])), 'S');
  for (const compression of [true, false]) assert.equal(unpacksWithin(XLSX.write(book, { type: 'buffer', bookType: 'xlsx', compression }), 50 * 1024 * 1024), true);

  const bomb = zipOf('xl/sharedStrings.xml', Buffer.alloc(60 * 1024 * 1024));
  assert.ok(bomb.length < 1024 * 1024);
  assert.equal(unpacksWithin(bomb, 50 * 1024 * 1024), false);
  // Lying about the unpacked size does not help.
  const directory = bomb.lastIndexOf(Buffer.from([0x50, 0x4b, 1, 2]));
  bomb.writeUInt32LE(10, directory + 24);
  assert.equal(unpacksWithin(bomb, 50 * 1024 * 1024), false);
  assert.equal(unpacksWithin(Buffer.from('PK not a zip at all, just text'), 1000), false);
  assert.equal(unpacksWithin(zipOf('a', Buffer.from('hello')), 5), true);
});
