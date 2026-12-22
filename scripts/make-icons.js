// アイコン（お茶碗）を外部ツールなしで PNG に書き出す。node scripts/make-icons.js
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const BG = [233, 162, 59]; // 背景のオレンジ
const BOWL = [255, 255, 255];
const RICE = [255, 246, 226];

// 0〜1 の座標で色を返す。maskable 用に絵は中央 60% に収める
function colorAt(x, y) {
  const cx = 0.5;
  // ご飯（上の半円）
  if (y <= 0.52 && (x - cx) ** 2 + ((y - 0.52) / 0.75) ** 2 <= 0.2 ** 2) return RICE;
  // 茶碗（下の半円）
  if (y >= 0.5 && y <= 0.52 + 0.22 && (x - cx) ** 2 + ((y - 0.5) / 0.9) ** 2 <= 0.25 ** 2) return BOWL;
  // 高台
  if (y > 0.69 && y < 0.74 && Math.abs(x - cx) < 0.09) return BOWL;
  return BG;
}

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size) {
  const SS = 4; // 4x4 のスーパーサンプリングで縁をなめらかに
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let py = 0; py < size; py++) {
    raw[py * (size * 3 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const c = colorAt((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size);
          acc[0] += c[0];
          acc[1] += c[1];
          acc[2] += c[2];
        }
      const o = py * (size * 3 + 1) + 1 + px * 3;
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(acc[i] / (SS * SS));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
  writeFileSync(new URL(`../icons/${name}`, import.meta.url), png(size));
}
console.log("icons written");
