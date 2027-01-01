import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/** Writes the precache list and a content hash into dist/sw.js so the game installs and plays offline. */
function serviceWorkerManifest(): Plugin {
  let outDir = 'dist';
  return {
    name: 'village-gta-sw-manifest',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    closeBundle() {
      const sw = path.join(outDir, 'sw.js');
      if (!fs.existsSync(sw)) return;
      const files: string[] = [];
      const walk = (d: string) => {
        for (const f of fs.readdirSync(d)) {
          const p = path.join(d, f);
          if (fs.statSync(p).isDirectory()) walk(p);
          else files.push(path.relative(outDir, p).split(path.sep).join('/'));
        }
      };
      walk(outDir);
      const list = files.filter((f) => f !== 'sw.js').sort();
      const hash = crypto.createHash('sha256');
      for (const f of list) hash.update(f).update(fs.readFileSync(path.join(outDir, f)));
      const src = fs
        .readFileSync(sw, 'utf8')
        .replace("'__SW_VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
        .replace('self.__PRECACHE__ || []', JSON.stringify(list.map((f) => `./${f}`)));
      fs.writeFileSync(sw, src);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [serviceWorkerManifest()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: { manualChunks: { three: ['three'] } },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
} as never);
