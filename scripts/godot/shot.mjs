// Serves the repo root and screenshots pages in headless Chromium.
// node scripts/godot/shot.mjs <url-path> <out.png> [width] [height] [waitTitle] [timeoutMs]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire('/projects/sandbox/.tools/pwnode/');
const { chromium } = require('playwright');
const [,, path, out, w = '1280', h = '720', waitTitle = 'ready', timeout = '120000'] = process.argv;
const root = normalize(join(import.meta.dirname, '..', '..'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.pck': 'application/octet-stream', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json' };
const srv = createServer(async (req, res) => {
  try {
    const p = normalize(join(root, decodeURIComponent(req.url.split('?')[0])));
    if (!p.startsWith(root)) throw new Error('outside');
    const body = await readFile(p.endsWith('/') ? join(p, 'index.html') : p);
    res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
const port = srv.address().port;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, hasTouch: process.env.TOUCH === '1', isMobile: process.env.TOUCH === '1' });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('crash', () => { console.log('CRASH; last logs:\n' + logs.slice(-30).join('\n')); });
await page.goto(`http://127.0.0.1:${port}${path}`);
try {
  await page.waitForFunction((t) => document.title.startsWith(t) || document.title.startsWith('error'), waitTitle, { timeout: +timeout });
} catch { logs.push('[timeout] waiting for title ' + waitTitle); }
if (process.env.ACTIONS) {
  for (const a of process.env.ACTIONS.split(';')) {
    const [k, ...v] = a.split(':');
    if (k === 'wait') await page.waitForTimeout(+v[0]);
    else if (k === 'key') await page.keyboard.press(v[0]);
    else if (k === 'down') await page.keyboard.down(v[0]);
    else if (k === 'up') await page.keyboard.up(v[0]);
    else if (k === 'click') await page.mouse.click(+v[0], +v[1]);
    else if (k === 'tap') await page.touchscreen.tap(+v[0], +v[1]);
    else if (k === 'shot') await page.screenshot({ path: v[0] });
  }
}
try { await page.screenshot({ path: out }); console.log('title:', await page.title()); } catch (e) { console.log('screenshot failed:', e.message.split('\n')[0]); }
console.log(logs.slice(-25).join('\n'));
await browser.close();
srv.close();
