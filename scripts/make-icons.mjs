/*
 * 웹 앱 아이콘(PNG)을 그려서 apps/game/public/icons 에 쓴다.
 *   npm run icons
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { draw, png } from './icon-art.mjs';

const OUT = fileURLToPath(new URL('../apps/game/public/icons/', import.meta.url));

mkdirSync(OUT, { recursive: true });
const jobs = [
  ['icon-32.png', 32, { bleed: false }],
  ['icon-180.png', 180, { bleed: true }],
  ['icon-192.png', 192, { bleed: false }],
  ['icon-512.png', 512, { bleed: false }],
  ['icon-maskable-512.png', 512, { bleed: true }],
];
for (const [name, size, opts] of jobs) {
  const buf = png(size, draw(opts));
  writeFileSync(OUT + name, buf);
  console.log(`${name}  ${size}×${size}  ${(buf.length / 1024).toFixed(1)} KB`);
}
