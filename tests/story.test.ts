import { describe, expect, it } from 'vitest';
import { Director, type StoryAPI } from '../src/game/director';
import { CHAPTERS, indexVoices } from '../src/data/story';
import { NOTES, KISSA } from '../src/data/notes';
import { ALL_BARKS, CAST } from '../src/data/cast';
import { newGame, decideEnding, computeVotes, budgetProjects, applyEffects, type GameState } from '../src/game/state';
import type { Dialog } from '../src/data/types';

function mockApi(state: GameState, choose: (d: Dialog) => number = () => 0) {
  const log: string[] = [];
  let player = { x: 0, z: 0 };
  let active = state.active;
  const api: StoryAPI = {
    state,
    playerPos: () => player,
    activeChar: () => active,
    switchTo: async (c) => { active = c; state.active = c; log.push(`switch:${c}`); },
    teleport: (p) => { player = { x: p[0], z: p[1] }; },
    setEnv: () => {},
    dialog: async (d) => { log.push(`dialog:${d.id}`); const c = choose(d); return d.choices ? c : -1; },
    lines: async () => {},
    note: async (id) => { log.push(`note:${id}`); },
    chapterCard: async (ch) => { log.push(`chapter:${ch.n}`); },
    markers: () => {},
    prompt: () => {},
    consumeInteract: () => false,
    placeNpc: () => {},
    clearStoryNpcs: () => {},
    spawnFight: () => { log.push('fight'); },
    enemiesLeft: () => 1,
    endFight: () => {},
    spawnVehicle: () => {},
    inVehicle: () => null,
    checkpoint: () => {},
    music: () => {},
    startChase: () => {},
    caught: () => false,
    stopChase: () => {},
    caughtSequence: async () => {},
    startProcession: () => {},
    processionDone: () => false,
    leaderPos: () => null,
    stopProcession: () => {},
    minigame: async () => ({ ok: true, score: 0.8 }),
    showResult: async (v) => { log.push(`result:${v.rahim}-${v.kalu}`); },
    build: (p) => { log.push(`build:${p}`); },
    interactFx: () => {},
    timer: () => {},
    toast: () => {},
    save: () => {},
    ending: async (id) => { log.push(`ending:${id}`); },
    objectiveChanged: (o) => { if (o) log.push(`obj:${o.id}`); },
    progress: () => {},
  };
  return { api, log };
}

async function playThrough(state: GameState, choose?: (d: Dialog) => number) {
  const { api, log } = mockApi(state, choose);
  const d = new Director(api);
  await d.begin(true);
  for (let i = 0; i < 2000 && d.phase !== 'ended'; i++) {
    d.forceComplete();
    d.update(0.016);
    await new Promise((r) => setTimeout(r, 0));
  }
  return { d, log };
}

describe('campaign', () => {
  it('plays every chapter 1-7 to an ending (honest path)', async () => {
    const s = newGame();
    const { d, log } = await playThrough(s, (dlg) => (dlg.id === 'c6_contractor' ? 2 : 0));
    expect(d.phase).toBe('ended');
    for (let n = 1; n <= 7; n++) expect(log).toContain(`chapter:${n}`);
    for (const ch of CHAPTERS)
      for (const o of ch.objectives) if (!o.when) expect(log, o.id).toContain(`obj:${o.id}`);
    expect(s.ending).toBe('soth');
    expect(s.flags.won).toBe(true);
    expect(s.built).toContain('bridge');
    expect([...s.unlocked].sort()).toEqual(['kalu', 'mitu', 'murobbi', 'oc', 'rahim', 'sumon']);
  });

  it('bribe + hiding documents gives Taka Mara ending', async () => {
    const s = newGame();
    await playThrough(s, (dlg) => (dlg.id === 'c6_contractor' ? 0 : dlg.id === 'c7_conscience' ? 1 : 0));
    expect(s.flags.tookBribe).toBe(true);
    expect(s.flags.docsHidden).toBe(true);
    expect(s.ending).toBe('takamara');
  });

  it('bribe + caught hiding documents gives Jail ending', () => {
    const s = newGame();
    s.flags.tookBribe = true;
    s.flags.docsCaught = true;
    expect(decideEnding(s)).toBe('jail');
  });

  it('returning the bribe can still be honest', async () => {
    const s = newGame();
    await playThrough(s, (dlg) => (dlg.id === 'c6_contractor' ? 0 : 0));
    expect(s.flags.returnedBribe).toBe(true);
    expect(s.ending).toBe('soth');
  });

  it('election always resolves to a win, via recount when needed', async () => {
    const s = newGame();
    s.meters.astha = 0;
    s.meters.sotota = 0;
    const v = computeVotes(s);
    expect(v.rahim).toBeLessThan(v.kalu);
    const { log } = await playThrough(s, (dlg) => {
      if (dlg.id === 'c5_presiding') { s.meters.astha = 0; s.meters.sotota = 0; s.meters.bhoy = 0; s.flags.rumorDebunked = false; s.flags.speechGreat = false; }
      return 0;
    });
    expect(log).toContain('obj:c5_recount');
    expect(s.flags.won).toBe(true);
    expect(s.votes!.rahim).toBeGreaterThan(s.votes!.kalu);
  });
});

describe('state', () => {
  it('meters clamp', () => {
    const s = newGame();
    applyEffects(s, { astha: 500, sotota: -500, taka: -1e9, heat: 9 });
    expect(s.meters.astha).toBe(100);
    expect(s.meters.sotota).toBe(0);
    expect(s.meters.taka).toBe(0);
    expect(s.heat).toBe(5);
  });
  it('budget projects', () => {
    expect(budgetProjects({ road: 900_000, bridge: 0, tubewell: 0, school: 0, relief: 0, pocket: 0 })).toEqual(['roadCheap']);
  });
});

describe('content', () => {
  it('every note referenced exists', () => {
    for (const ch of CHAPTERS) for (const o of ch.objectives) if (o.done?.note) expect(NOTES[o.done.note], o.done.note).toBeTruthy();
    expect(KISSA.length).toBe(27);
  });
  it('every line has Bangla and English text and a cast voice', () => {
    const v = indexVoices();
    expect(v.size).toBeGreaterThan(100);
    for (const [id, l] of v) {
      expect(l.bn.length, id).toBeGreaterThan(1);
      expect(l.en.length, id).toBeGreaterThan(1);
      expect(CAST[l.s], `${id} speaker ${l.s}`).toBeTruthy();
    }
    for (const b of ALL_BARKS) expect(CAST[b.who]).toBeTruthy();
  });
});
