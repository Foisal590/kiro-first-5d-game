#!/usr/bin/env node
// Build-time voice generation with Microsoft Edge neural TTS (bn-BD / bn-IN voices).
// Usage: node scripts/gen-voices.mjs [--optional] [--force]
// Reads every scripted story line and bark, writes public/voices/<id>.mp3 and manifest.json.
// Existing clips whose text and voice are unchanged are skipped, so rebuilds are cheap.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'voices');
const optional = process.argv.includes('--optional');
const force = process.argv.includes('--force');

const { CHAPTERS: _c, indexVoices } = await import('../src/data/story.ts');
const { CAST, ALL_BARKS } = await import('../src/data/cast.ts');
void _c;

const jobs = [];
for (const [id, line] of indexVoices()) {
  const spec = CAST[line.s] ?? CAST.villager;
  jobs.push({ id, text: line.bn, ...spec });
}
for (const b of ALL_BARKS) jobs.push({ id: b.id, text: b.bn, ...CAST[b.who] });

mkdirSync(outDir, { recursive: true });
const manifestPath = join(outDir, 'manifest.json');
const old = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { clips: {} };

function pickRunner() {
  const env = { ...process.env, UV_TOOL_DIR: process.env.UV_TOOL_DIR ?? '/tmp/uvtools', UV_CACHE_DIR: process.env.UV_CACHE_DIR ?? '/tmp/uvcache' };
  const candidates = [
    ['edge-tts', []],
    ['uvx', ['edge-tts']],
    ['python3', ['-m', 'edge_tts']],
  ];
  for (const [cmd, pre] of candidates) {
    const r = spawnSync(cmd, [...pre, '--help'], { env, stdio: 'ignore' });
    if (r.status === 0) return { cmd, pre, env };
  }
  return null;
}

const hash = (j) => createHash('sha1').update(`${j.voice}|${j.rate}|${j.pitch}|${j.text}`).digest('hex').slice(0, 12);
const todo = jobs.filter((j) => {
  const f = join(outDir, `${j.id}.mp3`);
  return force || !existsSync(f) || statSync(f).size < 1000 || old.clips[j.id] !== hash(j);
});

const clips = {};
for (const j of jobs) if (!todo.includes(j)) clips[j.id] = old.clips[j.id];

if (todo.length === 0) {
  console.log(`[voices] all ${jobs.length} clips up to date`);
  writeFileSync(manifestPath, JSON.stringify({ generated: old.generated ?? new Date().toISOString(), clips }, null, 1));
  process.exit(0);
}

const runner = pickRunner();
if (!runner) {
  const msg = `[voices] edge-tts not available; ${todo.length} clips missing (game falls back to subtitles)`;
  if (optional) {
    console.warn(msg);
    writeFileSync(manifestPath, JSON.stringify({ generated: old.generated, clips }, null, 1));
    process.exit(0);
  }
  console.error(msg);
  process.exit(1);
}

console.log(`[voices] generating ${todo.length} of ${jobs.length} clips with ${runner.cmd}`);
let failed = 0;
function run(j) {
  return new Promise((resolve) => {
    const args = [...runner.pre, '--voice', j.voice, `--rate=${j.rate}`, `--pitch=${j.pitch}`, '--text', j.text, '--write-media', join(outDir, `${j.id}.mp3`)];
    const p = spawn(runner.cmd, args, { env: runner.env, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    const timer = setTimeout(() => p.kill('SIGKILL'), 60000);
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) clips[j.id] = hash(j);
      else {
        failed++;
        console.warn(`[voices] failed ${j.id}: ${err.trim().split('\n').pop()}`);
      }
      resolve();
    });
  });
}
const queue = [...todo];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (queue.length) await run(queue.shift());
  }),
);
writeFileSync(manifestPath, JSON.stringify({ generated: new Date().toISOString(), clips }, null, 1));
console.log(`[voices] done: ${Object.keys(clips).length}/${jobs.length} clips, ${failed} failed`);
if (failed && !optional) process.exit(1);
