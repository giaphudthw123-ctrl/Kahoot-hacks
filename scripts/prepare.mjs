import { mkdir, copyFile, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';

await mkdir('extension/shared', { recursive: true });
await copyFile('src/core/answers.mjs', 'extension/shared/answers.mjs');
// Small local app icon; no network asset or embedded personal data.
const width = 64, rows = Buffer.alloc((width * 4 + 1) * width);
const glyph = ['10001','10010','10100','11000','10100','10010','10001'];
for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
  const gx = Math.floor((x - 17) / 6), gy = Math.floor((y - 11) / 6);
  const ink = gx >= 0 && gx < 5 && gy >= 0 && gy < 7 && glyph[gy][gx] === '1';
  const index = y * (width * 4 + 1) + 1 + x * 4;
  rows.set(ink ? [24, 36, 12, 255] : [199, 255, 113, 255], index);
}
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type), length = Buffer.alloc(4), crc = Buffer.alloc(4);
  length.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(width, 4); ihdr[8] = 8; ihdr[9] = 6;
await writeFile('src/app/icon.png', Buffer.concat([
  Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0)),
]));
console.log('Đã chuẩn bị extension/shared và icon app.');
