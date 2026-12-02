/*
 * 앱 아이콘 그림과 PNG 쓰기. 외부 도구 없이 Node 만으로 돈다.
 * 그림: 어두운 바탕 위의 지구, 그리고 한 점의 발원지.
 * make-icons.mjs(웹 아이콘)와 android-brand.mjs(Android 앱 아이콘)가 함께 쓴다.
 */
import { deflateSync } from 'node:zlib';

// ── PNG 쓰기 ──
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
};

/** pixel(u, v) → [r, g, b, a] (0~1). 3×3 초표본으로 가장자리를 다듬는다. */
export function png(size, pixel) {
  const SS = 3;
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const p = pixel((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size);
          r += p[0] * p[3];
          g += p[1] * p[3];
          b += p[2] * p[3];
          a += p[3];
        }
      }
      const o = y * stride + 1 + x * 4;
      raw[o] = a ? Math.round((r / a) * 255) : 0;
      raw[o + 1] = a ? Math.round((g / a) * 255) : 0;
      raw[o + 2] = a ? Math.round((b / a) * 255) : 0;
      raw[o + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 채널당 8비트
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── 그림 ──
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v) => Math.max(0, Math.min(1, v));
const over = (dst, src, alpha) => mix(dst, src, clamp(alpha));

const BG_IN = hex('#12263f');
const BG_OUT = hex('#060d18');
const SEA_LIT = hex('#2f6aa3');
const SEA_DARK = hex('#0a1829');
const LAND = hex('#4d8aa8');
const RIM = hex('#9cc8f0');
const EMBER = hex('#ff6b35');
const EMBER_HOT = hex('#ffd2b8');

const LANDS = [
  [0.4, 0.42, 0.105, 0.14],
  [0.33, 0.62, 0.06, 0.075],
  [0.62, 0.6, 0.1, 0.07],
  [0.56, 0.3, 0.07, 0.045],
];

export function draw({ bleed, radius }) {
  const R = radius ?? (bleed ? 0.29 : 0.34);
  const corner = 0.225;
  return (u, v) => {
    // 바탕: 둥근 사각형 (maskable 은 가득 채운다)
    let alpha = 1;
    if (!bleed) {
      const dx = Math.max(0, Math.abs(u - 0.5) - (0.5 - corner));
      const dy = Math.max(0, Math.abs(v - 0.5) - (0.5 - corner));
      if (Math.hypot(dx, dy) > corner) alpha = 0;
    }
    let c = mix(BG_IN, BG_OUT, clamp(Math.hypot(u - 0.5, v - 0.34) / 0.75));

    const d = Math.hypot(u - 0.5, v - 0.5);
    // 대기
    if (d > R) c = over(c, SEA_LIT, 0.42 * clamp(1 - (d - R) / 0.1) ** 2);
    // 지구
    if (d <= R) {
      const shade = clamp(Math.hypot(u - 0.4, v - 0.37) / (R * 1.75));
      let g = mix(SEA_LIT, SEA_DARK, shade ** 0.9);
      const k = R / 0.34;
      for (const [lx, ly, rx, ry] of LANDS) {
        const ex = (u - (0.5 + (lx - 0.5) * k)) / (rx * k);
        const ey = (v - (0.5 + (ly - 0.5) * k)) / (ry * k);
        if (ex * ex + ey * ey <= 1) g = mix(g, mix(LAND, SEA_DARK, shade * 0.75), 0.6);
      }
      c = g;
      // 테두리 빛
      c = over(c, RIM, 0.55 * clamp(1 - (R - d) / 0.016));
    }
    // 발원지
    const k = R / 0.34;
    const ed = Math.hypot(u - (0.5 + 0.105 * k), v - (0.5 - 0.085 * k)) / k;
    c = over(c, EMBER, 0.6 * clamp(1 - ed / 0.17) ** 2);
    c = over(c, EMBER, 0.75 * clamp(1 - Math.abs(ed - 0.092) / 0.009));
    if (ed < 0.05) c = mix(EMBER_HOT, EMBER, clamp(ed / 0.05) ** 1.5);
    return [c[0], c[1], c[2], alpha];
  };
}

/** 한 가지 색으로 채운 작은 그림 (시작 화면 바탕용) */
export function solid(size, color) {
  const c = hex(color);
  return png(size, () => [c[0], c[1], c[2], 1]);
}
