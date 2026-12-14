import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter none
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawPhoneGuardIcon(size, safeMarginRatio = 0.0) {
  const buf = Buffer.alloc(size * size * 4);
  const bg = [9, 13, 22, 255]; // #090D16
  const card = [19, 29, 43, 255]; // #131D2B
  const cyan = [0, 229, 255, 255]; // #00E5FF
  const blue = [56, 189, 248, 255]; // #38BDF8
  const green = [34, 197, 94, 255]; // #22C55E

  const scale = 1 - safeMarginRatio * 2;
  const offset = size * safeMarginRatio;

  const setPx = (x, y, col) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    buf[idx] = col[0];
    buf[idx + 1] = col[1];
    buf[idx + 2] = col[2];
    buf[idx + 3] = col[3];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      setPx(x, y, bg);
      // Map pixel into normalized [0..1] inside icon safe zone
      const nx = (x - offset) / (size * scale);
      const ny = (y - offset) / (size * scale);
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) continue;

      // Shield outer & inner SDF approximation
      const dx = Math.abs(nx - 0.5);
      let maxW = 0;
      if (ny >= 0.14 && ny <= 0.52) {
        maxW = 0.31;
      } else if (ny > 0.52 && ny <= 0.88) {
        const t = (ny - 0.52) / (0.88 - 0.52);
        maxW = 0.31 * (1 - t * t * 0.96);
      }
      // Top chevron slope of shield
      const topSlopeY = 0.14 + dx * 0.32;
      const inShield = ny >= topSlopeY && ny <= 0.88 && dx <= maxW;
      const borderShield =
        inShield &&
        (ny - topSlopeY < 0.042 ||
          0.88 - ny < 0.032 ||
          maxW - dx < 0.042);

      if (borderShield) {
        setPx(x, y, cyan);
      } else if (inShield) {
        setPx(x, y, card);
      }

      // Inner smartphone rectangle
      const inPhoneOuter = nx >= 0.38 && nx <= 0.62 && ny >= 0.31 && ny <= 0.71;
      const inPhoneInner = nx >= 0.405 && nx <= 0.595 && ny >= 0.335 && ny <= 0.685;
      if (inPhoneOuter && !inPhoneInner) {
        setPx(x, y, blue);
      } else if (inPhoneInner) {
        setPx(x, y, bg);
        // Notch pill
        if (nx >= 0.45 && nx <= 0.55 && ny >= 0.355 && ny <= 0.372) {
          setPx(x, y, blue);
        }
        // Green check pulse bar
        const dCheck1 = Math.abs(ny - (0.48 + (nx - 0.44) * 1.1));
        const dCheck2 = Math.abs(ny - (0.545 - (nx - 0.495) * 1.25));
        if (
          (nx >= 0.44 && nx <= 0.498 && dCheck1 < 0.018) ||
          (nx >= 0.495 && nx <= 0.565 && dCheck2 < 0.018)
        ) {
          setPx(x, y, green);
        }
      }
    }
  }
  return encodePNG(size, size, buf);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), drawPhoneGuardIcon(192, 0.04));
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), drawPhoneGuardIcon(512, 0.04));
fs.writeFileSync(path.join(outDir, 'pwa-maskable-512x512.png'), drawPhoneGuardIcon(512, 0.16));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), drawPhoneGuardIcon(180, 0.08));
console.log('Generated PWA PNG icons in public/');
