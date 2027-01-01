// Bakes the web version's terrain height field and ground classes into small binary grids
// for the Godot project, so phones skip the noise/road-distance math at startup.
// Usage: node scripts/godot/bake-terrain.mjs   (uses npx esbuild to load the TS sources)
import { execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const tmp = join(process.env.TMPDIR || '/tmp', 'terrain-bundle.mjs');
execSync(
  `npx -y esbuild@0.25.0 ${join(root, 'src/world/height.ts')} --bundle --format=esm --platform=node --outfile=${tmp} --log-level=warning`,
  { stdio: 'inherit' },
);
const H = await import(tmp);
const M = await import(join(root, 'src/data/map.ts'));

const N = 261; // 2 m cells over [-260, 260]
const HALF = 260;
const STEP = (HALF * 2) / (N - 1);
const heights = new Float32Array(N * N);
const ground = new Uint8Array(N * N);
// 0 grass, 1 paddy, 2 road, 3 settlement yard, 4 water, 5 school field
for (let j = 0; j < N; j++) {
  for (let i = 0; i < N; i++) {
    const x = -HALF + i * STEP;
    const z = -HALF + j * STEP;
    heights[j * N + i] = H.baseHeight(x, z);
    let g = 0;
    const inPond = Math.hypot(x - M.POND.x, z - M.POND.z) < M.POND.r - 1;
    if (M.inRiver(x, z, -1) || inPond) g = 4;
    else if (M.distToRoad(x, z) < 2.8) g = 2;
    else if (Math.abs(x - M.LOC.field[0]) < 22 && Math.abs(z - M.LOC.field[1]) < 30) g = 5;
    else if (M.isPaddy(x, z)) g = 1;
    else if (M.nearSettlement(x, z, -6)) g = 3;
    ground[j * N + i] = g;
  }
}
const out = join(root, 'godot', 'data');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'terrain.bin'), Buffer.from(heights.buffer));
writeFileSync(join(out, 'ground.bin'), Buffer.from(ground.buffer));
console.log(`baked ${N}x${N} grid, step ${STEP} m`);
