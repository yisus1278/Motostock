import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(size, drawPixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = drawPixel(x / size, y / size);
      const p = rowStart + 1 + x * 4;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
      raw[p + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundedRect(nx, ny, pad, r) {
  const x = Math.max(0, Math.abs(nx - 0.5) - (0.5 - pad - r));
  const y = Math.max(0, Math.abs(ny - 0.5) - (0.5 - pad - r));
  return x * x + y * y <= r * r;
}

function drawBrandIcon(nx, ny, maskable) {
  const bgDark = [15, 23, 42, 255]; // #0F172A
  const panel = [30, 41, 59, 255]; // #1E293B
  const orange = [234, 88, 12, 255]; // #EA580C
  const visor = [56, 189, 248, 255]; // #38BDF8
  const white = [248, 250, 252, 255]; // #F8FAFC

  if (!maskable && !inRoundedRect(nx, ny, 0.0, 0.21)) {
    return [0, 0, 0, 0];
  }

  let color = bgDark;
  const s = maskable ? 0.78 : 1.0;
  const px = (nx - 0.5) / s + 0.5;
  const py = (ny - 0.5) / s + 0.5;

  if (inRoundedRect(px, py, 0.08, 0.16)) {
    color = panel;
  }

  // Helmet dome silhouette
  const dx = px - 0.52;
  const dy = py - 0.48;
  if (dx * dx / (0.27 * 0.27) + dy * dy / (0.21 * 0.21) <= 1 && py <= 0.58) {
    color = orange;
  }
  // Helmet chin bar
  if (px >= 0.34 && px <= 0.76 && py >= 0.50 && py <= 0.59) {
    color = orange;
  }
  // Visor slit
  if (px >= 0.50 && px <= 0.74 && py >= 0.39 && py <= 0.49 && Math.pow((px - 0.52) / 0.25, 2) + Math.pow((py - 0.48) / 0.19, 2) <= 1) {
    color = visor;
  }
  // Two wheels underneath
  const w1 = Math.hypot(px - 0.34, py - 0.67);
  const w2 = Math.hypot(px - 0.67, py - 0.67);
  if (w1 <= 0.085 || w2 <= 0.085) {
    color = white;
  }
  if (w1 <= 0.042 || w2 <= 0.042) {
    color = bgDark;
  }
  // Axle bar
  if (px >= 0.40 && px <= 0.61 && py >= 0.648 && py <= 0.692) {
    color = orange;
  }

  return color;
}

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(
  path.join(outDir, 'icon-192.png'),
  encodePng(192, (x, y) => drawBrandIcon(x, y, false)),
);
fs.writeFileSync(
  path.join(outDir, 'icon-512.png'),
  encodePng(512, (x, y) => drawBrandIcon(x, y, false)),
);
fs.writeFileSync(
  path.join(outDir, 'maskable-512.png'),
  encodePng(512, (x, y) => drawBrandIcon(x, y, true)),
);
fs.writeFileSync(
  path.join(outDir, 'apple-touch-icon-180.png'),
  encodePng(180, (x, y) => drawBrandIcon(x, y, true)),
);

console.log('Generated PNG icons in public/icons/');
