// Renders the app icon (tea-cup election symbol with steam on deep green) to PNG with Playwright.
// Usage: node scripts/make-icons.mjs  -> public/icons/{icon-192,icon-512,maskable-512,apple-touch-icon}.png
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${pad ? 0 : 14}" fill="#0e1a16"/>
  <g transform="translate(${pad ? 6.4 : 0} ${pad ? 6.4 : 0}) scale(${pad ? 0.8 : 1})">
    <path d="M13 34h30v6a10 10 0 0 1-10 10h-10a10 10 0 0 1-10-10z" fill="#ffb703"/>
    <path d="M43 36h3.5a5.5 5.5 0 0 1 0 11H42" stroke="#ffb703" stroke-width="3.6" fill="none" stroke-linecap="round"/>
    <path d="M10 54h36" stroke="#2a9d8f" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M22 28c0-5 5-5 5-10M31 28c0-5 5-5 5-10" stroke="#e63946" stroke-width="3.2" fill="none" stroke-linecap="round"/>
  </g></svg>`;
const out = 'public/icons';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage();
for (const [name, size, pad] of [['icon-192', 192, false], ['icon-512', 512, false], ['maskable-512', 512, true], ['apple-touch-icon', 180, true]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<html><body style="margin:0;background:transparent">${svg(pad).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await p.screenshot({ path: `${out}/${name}.png`, omitBackground: !pad });
}
await b.close();
console.log('icons written to', out);
