// Pure game state. No three.js imports so it can be unit tested in node.

export type CharId = 'rahim' | 'sumon' | 'mitu' | 'kalu' | 'oc' | 'murobbi';
export const ALL_CHARS: CharId[] = ['rahim', 'sumon', 'mitu', 'kalu', 'oc', 'murobbi'];

export type MeterId = 'astha' | 'sotota' | 'taka' | 'bhoy';

export interface Meters {
  astha: number; // trust 0..100
  sotota: number; // honesty 0..100
  taka: number; // money in BDT
  bhoy: number; // fear 0..100
}

export type Effects = Partial<Meters> & { heat?: number };

export type Season = 'hemonto' | 'sheet' | 'boshonto' | 'grishmo' | 'borsha' | 'shorat';

export interface Budget {
  road: number;
  bridge: number;
  tubewell: number;
  school: number;
  relief: number;
  pocket: number; // satire: "personal fund"
}

export interface SideProgress {
  tea: number;
  race: number;
  fish: number;
  football: number;
}

export interface GameState {
  version: number;
  chapter: number; // 1..7, 8 = epilogue/free roam
  objective: number; // index inside chapter
  meters: Meters;
  heat: number; // police stars 0..5
  flags: Record<string, boolean>;
  promises: string[];
  budget: Budget | null;
  built: string[]; // project ids visibly built in the world
  unlocked: CharId[];
  active: CharId;
  timeOfDay: number; // hours 0..24
  day: number;
  season: Season;
  rain: number; // 0..1
  side: SideProgress;
  collected: string[]; // kissa lanterns
  postersPlaced: number[]; // ward numbers
  arrests: number;
  knockouts: number;
  votes: { rahim: number; kalu: number; byWard: number[] } | null;
  ending: EndingId | null;
  playSeconds: number;
  notesSeen: string[];
  lang: 'bn' | 'en';
  /** villagers greeted on the chairman's walkabout */
  greets?: number;
}

export type EndingId = 'soth' | 'takamara' | 'jail';

export const SAVE_VERSION = 3;

export function newGame(lang: 'bn' | 'en' = 'bn'): GameState {
  return {
    version: SAVE_VERSION,
    chapter: 1,
    objective: 0,
    meters: { astha: 30, sotota: 60, taka: 50000, bhoy: 10 },
    heat: 0,
    flags: {},
    promises: [],
    budget: null,
    built: [],
    unlocked: ['rahim'],
    active: 'rahim',
    timeOfDay: 7.5,
    day: 1,
    season: 'hemonto',
    rain: 0,
    side: { tea: 0, race: 0, fish: 0, football: 0 },
    collected: [],
    postersPlaced: [],
    arrests: 0,
    knockouts: 0,
    votes: null,
    ending: null,
    playSeconds: 0,
    notesSeen: [],
    lang,
  };
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export function applyEffects(s: GameState, fx: Effects | undefined): void {
  if (!fx) return;
  const m = s.meters;
  if (fx.astha) m.astha = clamp(m.astha + fx.astha, 0, 100);
  if (fx.sotota) m.sotota = clamp(m.sotota + fx.sotota, 0, 100);
  if (fx.bhoy) m.bhoy = clamp(m.bhoy + fx.bhoy, 0, 100);
  if (fx.taka) m.taka = Math.max(0, Math.round(m.taka + fx.taka));
  if (fx.heat) s.heat = clamp(s.heat + fx.heat, 0, 5);
}

export function unlock(s: GameState, c: CharId): void {
  if (!s.unlocked.includes(c)) s.unlocked.push(c);
}

/** Vote model: each of 9 wards has 1000-1600 voters. Support depends on meters, ward work and posters. */
export const WARD_VOTERS = [1240, 1180, 1420, 1310, 1560, 1090, 1350, 1270, 1150];

export function computeVotes(s: GameState): { rahim: number; kalu: number; byWard: number[] } {
  const m = s.meters;
  const byWard: number[] = [];
  let rahim = 0;
  let kalu = 0;
  for (let w = 0; w < 9; w++) {
    const voters = WARD_VOTERS[w];
    const turnout = 0.62 + (s.flags.lineHelped ? 0.08 : 0) + (w % 3) * 0.02;
    let share = 0.3 + m.astha * 0.004 + (m.sotota - 50) * 0.001 + m.bhoy * 0.0008;
    if (s.postersPlaced.includes(w + 1)) share += 0.03;
    if (s.flags[`ward${w + 1}Visit`]) share += 0.04;
    if (s.flags.rumorDebunked) share += 0.03;
    else share -= 0.05;
    if (s.flags.speechGreat) share += 0.04;
    if (s.flags.salishFair) share += 0.02;
    if (s.flags.ballotGuarded) share += 0.03;
    share += Math.min(0.06, (s.side.tea + s.side.race + s.side.fish + s.side.football) * 0.006);
    share = clamp(share, 0.15, 0.85);
    const cast = Math.round(voters * turnout);
    const r = Math.round(cast * share);
    byWard.push(r);
    rahim += r;
    kalu += cast - r;
  }
  return { rahim, kalu, byWard };
}

/** Bribe evidence the dudok (anti-corruption) investigators can find. */
export function evidenceScore(s: GameState): number {
  let e = 0;
  if (s.flags.tookBribe) e += 60;
  if (s.flags.returnedBribe) e -= 70;
  if (s.flags.docsHidden) e -= 45;
  if (s.flags.docsCaught) e += 50;
  if (s.budget) e += Math.round((s.budget.pocket / 1_000_000) * 4);
  e += s.arrests * 6;
  return e;
}

export function decideEnding(s: GameState): EndingId {
  const ev = evidenceScore(s);
  if (s.flags.docsCaught || ev >= 55 || s.arrests >= 5) return 'jail';
  if (s.flags.tookBribe && !s.flags.returnedBribe) return 'takamara';
  if ((s.budget?.pocket ?? 0) >= 1_500_000) return 'takamara';
  if (s.meters.sotota >= 45) return 'soth';
  return 'takamara';
}

export const BUDGET_TOTAL = 10_000_000; // 1 crore taka

export function budgetProjects(b: Budget): string[] {
  const out: string[] = [];
  if (b.road >= 2_000_000) out.push('road');
  else if (b.road >= 800_000) out.push('roadCheap');
  if (b.bridge >= 2_500_000) out.push('bridge');
  if (b.tubewell >= 600_000) out.push('tubewell');
  if (b.school >= 1_000_000) out.push('school');
  if (b.relief >= 1_000_000) out.push('relief');
  return out;
}

export function budgetFx(b: Budget): Effects {
  const sum = b.road + b.bridge + b.tubewell + b.school + b.relief + b.pocket;
  const pocketShare = b.pocket / Math.max(1, sum);
  return {
    sotota: Math.round(15 - pocketShare * 80),
    astha: Math.round(budgetProjects(b).length * 3 - pocketShare * 20),
    taka: Math.round(b.pocket),
  };
}
