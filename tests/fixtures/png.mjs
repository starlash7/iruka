import { deflateSync, crc32 } from 'node:zlib';
function chunk(type, body) {
  const b = Buffer.alloc(body.length + 12);
  b.writeUInt32BE(body.length);
  b.write(type, 4);
  body.copy(b, 8);
  b.writeUInt32BE(crc32(b.subarray(4, -4)), b.length - 4);
  return b;
}
/** A valid 1x1 RGBA image. `red` makes it a different file. */
export function png(red = 20) {
  const h = Buffer.alloc(13);
  h.writeUInt32BE(1);
  h.writeUInt32BE(1, 4);
  h[8] = 8;
  h[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', h),
    chunk('IDAT', deflateSync(Buffer.from([0, red, 40, 50, 255]))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
