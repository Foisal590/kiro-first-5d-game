// Exports the web version's game content (story, cast, notes, map, mini-game text) to JSON
// for the Godot project, so both versions share the exact same writing.
// Run with Node 22.6+ (type stripping): node scripts/godot/export-data.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'godot', 'data');
mkdirSync(out, { recursive: true });

const story = await import(join(root, 'src/data/story.ts'));
const cast = await import(join(root, 'src/data/cast.ts'));
const notes = await import(join(root, 'src/data/notes.ts'));
const map = await import(join(root, 'src/data/map.ts'));

story.indexVoices(); // fills line.v = voice clip id

// `when` conditions are tiny flag checks; turn them into "flag" / "!flag" terms joined by "|".
function whenExpr(fn) {
  const src = fn.toString().replace(/^\(?s\)?\s*=>\s*/, '').trim();
  const expr = src.replace(/!!s\.flags\.(\w+)/g, '$1').replace(/!s\.flags\.(\w+)/g, '!$1').replace(/\s*\|\|\s*/g, '|');
  if (!/^[!\w|]+$/.test(expr)) throw new Error(`Unsupported when(): ${src}`);
  return expr;
}

const chapters = story.CHAPTERS.map((ch) => ({
  ...ch,
  objectives: ch.objectives.map((o) => {
    const copy = { ...o };
    if (o.when) copy.when = whenExpr(o.when);
    return copy;
  }),
}));

// Pull plain literal constants out of TS modules that also import three.js.
function extractConst(file, name) {
  const src = readFileSync(join(root, file), 'utf8');
  const at = src.indexOf(`const ${name}`);
  if (at < 0) throw new Error(`${name} not found in ${file}`);
  let i = src.indexOf('=', at) + 1;
  while (/\s/.test(src[i])) i++;
  const start = i;
  let depth = 0;
  let quote = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') {
      depth--;
      if (depth === 0) break;
    }
  }
  return new Function(`return ${src.slice(start, i + 1)}`)();
}

const write = (name, data) => {
  writeFileSync(join(out, name), JSON.stringify(data, null, 1) + '\n');
  console.log('wrote', name);
};

write('story.json', { chapters, endings: story.ENDING_LINES });
write('cast.json', {
  voices: cast.CAST,
  barks: {
    memes: cast.MEMES, miking: cast.MIKING, song: cast.SONG, reactions: cast.REACTIONS,
    crowd: cast.CROWD, speech: cast.SPEECH, side: cast.SIDE, greet: cast.GREET,
  },
});
write('notes.json', { notes: notes.NOTES, kissa: notes.KISSA });
write('map.json', {
  world_half: map.WORLD_HALF, loc: map.LOC, ward_hubs: map.WARD_HUBS, villages: map.VILLAGES,
  roads: map.ROADS, pond: map.POND, bridge: map.BRIDGE, river_half_width: map.RIVER_HALF_WIDTH,
  visit_spots: map.VISIT_SPOTS, kissa_spots: map.kissaSpots(),
  poster_spots: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((w) => map.posterSpot(w)),
});
write('minigames.json', {
  live_q: extractConst('src/game/minigames.ts', 'LIVE_Q'),
  live_chatter: extractConst('src/game/minigames.ts', 'LIVE_CHATTER'),
  speech_rounds: extractConst('src/game/minigames.ts', 'SPEECH_ROUNDS'),
  teas: extractConst('src/game/minigames.ts', 'TEAS'),
  side_names: extractConst('src/game/minigames.ts', 'SIDE_NAMES'),
  rumor_talk: extractConst('src/game/director.ts', 'RUMOR_TALK'),
  relief_wards: extractConst('src/game/director.ts', 'RELIEF_WARDS'),
});
