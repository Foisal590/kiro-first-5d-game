// Story director: runs chapter objectives against an abstract world API.
// No three.js here, so the whole campaign can be simulated in unit tests.
import { CHAPTERS, ENDING_LINES } from '../data/story';
import type { Chapter, Dialog, Line, MinigameId, Objective, Place, Setup, Speaker } from '../data/types';
import { LOC, type V2, VISIT_SPOTS, WARD_HUBS, posterSpot, type GreetKind } from '../data/map';
import {
  applyEffects, budgetFx, budgetProjects, computeVotes, decideEnding, unlock,
  type Budget, type CharId, type EndingId, type GameState,
} from './state';

export type VehicleKind = 'van' | 'rickshaw';

export interface MinigameResult {
  ok: boolean;
  score?: number;
  budget?: Budget;
  caught?: boolean;
}

export interface StoryAPI {
  state: GameState;
  playerPos(): { x: number; z: number };
  activeChar(): CharId;
  switchTo(c: CharId): Promise<void>;
  teleport(p: V2): void;
  setEnv(s: Setup): void;
  dialog(d: Dialog): Promise<number>;
  lines(lines: Line[], cinematicAt?: V2): Promise<void>;
  note(id: string): Promise<void>;
  chapterCard(ch: Chapter): Promise<void>;
  markers(points: V2[], label?: string): void;
  prompt(text: string | null): void;
  consumeInteract(): boolean;
  placeNpc(id: Speaker, at: V2, variant?: string): void;
  clearStoryNpcs(): void;
  spawnFight(at: V2, enemies: number, allies: number, boss: boolean): void;
  enemiesLeft(): number;
  endFight(): void;
  spawnVehicle(kind: VehicleKind, at: V2): void;
  inVehicle(): VehicleKind | null;
  checkpoint(p: V2 | null): void;
  music(kind: 'miking' | 'song' | 'tension' | null): void;
  startChase(): void;
  caught(): boolean;
  stopChase(): void;
  caughtSequence(): Promise<void>;
  startProcession(route: V2[]): void;
  processionDone(): boolean;
  leaderPos(): V2 | null;
  stopProcession(): void;
  minigame(id: MinigameId, hard: boolean): Promise<MinigameResult>;
  showResult(v: { rahim: number; kalu: number; byWard: number[] }, recount: boolean): Promise<void>;
  build(project: string): void;
  interactFx(kind: string, at: V2): void;
  /** Chairman's visit greeting (kolakuli, handshake, chocolate). Optional so headless tests can skip it. */
  greet?(kind: GreetKind, at: V2): Promise<void>;
  timer(seconds: number | null): void;
  toast(text: { bn: string; en: string }): void;
  save(): void;
  ending(id: EndingId, lines: Line[]): Promise<void>;
  objectiveChanged(o: Objective | null, ch: Chapter | null): void;
  progress(done: number, total: number): void;
}

const T = (bn: string, en: string) => ({ bn, en });

export function resolvePlace(p: Place): V2 {
  return typeof p === 'string' ? (LOC[p] as V2) : p;
}

const RUMOR_SPOTS: V2[] = [
  [LOC.bazar[0] + 6, LOC.bazar[1] + 6],
  [LOC.chaDokan[0] - 8, LOC.chaDokan[1] - 6],
  [LOC.mosque[0] + 9, LOC.mosque[1] + 3],
];
const RUMOR_TALK: Line[][] = [
  [
    { s: 'villager', bn: 'দেখছেন? রহিমের দশটা বাড়ি! ছবিতে আছে!', en: 'See? Rahim\'s ten houses! It\'s in the photo!' },
    { s: 'mitu', bn: 'ছবিটা জুম করেন। জানালাগুলা কপি-পেস্ট, আর আকাশে দুইটা সূর্য!', en: 'Zoom into the photo. The windows are copy-pasted, and there are two suns in the sky!' },
    { s: 'villager', bn: 'হায় হায়, দুইটা সূর্য! আমি তো শেয়ার দিয়া ফেলছি।', en: 'Oh no, two suns! I already shared it.' },
  ],
  [
    { s: 'villager', bn: 'শুনছি রহিম শহরে বাড়ি কিনছে, নিজের চোখে না দেখলেও শুনছি!', en: 'I heard Rahim bought houses in the city. I didn\'t see it, but I heard it!' },
    { s: 'mitu', bn: 'কার কাছে শুনছেন? যে পেজ থেকে আসছে, সেটা দুই দিন আগে খোলা, নাম "সত্য খবর ১০০%"।', en: 'Heard it from whom? The page that posted it was created two days ago, called "100% True News".' },
    { s: 'villager', bn: 'নামে যদি সত্য লেখা লাগে, তাইলে তো সন্দেহ!', en: 'If it has to say "true" in its name, that\'s suspicious!' },
  ],
  [
    { s: 'villager', bn: 'ফরওয়ার্ড মেসেজ আসছে, দশজনরে না পাঠাইলে নাকি গুনাহ!', en: 'I got a forwarded message, it says it\'s a sin not to send it to ten people!' },
    { s: 'mitu', bn: 'চাচা, এই মেসেজ প্রতি বছর আসে, খালি নাম বদলায়। শেয়ার না করাই সওয়াব।', en: 'Chacha, this message comes every year with a new name. Not sharing it is the good deed.' },
    { s: 'villager', bn: 'তাইলে আজকে আমি সওয়াব কামাইলাম!', en: 'Then today I earned a good deed!' },
  ],
];

const RELIEF_WARDS = [4, 9, 5, 2, 8];
const PROJECT_SPOTS: Record<string, V2> = {
  road: LOC.constructionRoad as V2,
  roadCheap: LOC.constructionRoad as V2,
  bridge: LOC.constructionBridge as V2,
  tubewell: [WARD_HUBS[0][0] + 12, WARD_HUBS[0][1] + 10],
  school: [LOC.school[0] + 10, LOC.school[1] + 8],
};

type Phase = 'idle' | 'busy' | 'active' | 'ended';

export class Director {
  phase: Phase = 'idle';
  private obj: Objective | null = null;
  private remaining: V2[] = [];
  private totalSpots = 0;
  private routeIdx = 0;
  private route: V2[] = [];
  private timeLeft = 0;
  private stage = 0; // sub-stage inside an objective
  private forced = false;
  private outside = 0;
  /** Bumped on every (re)start so stale async story chains from a previous jump stop themselves. */
  private gen = 0;

  constructor(private api: StoryAPI) {}

  get chapter(): Chapter | null {
    return CHAPTERS[this.api.state.chapter - 1] ?? null;
  }
  get objective(): Objective | null {
    return this.obj;
  }

  /** Begin (or resume) the story from saved state. */
  async begin(fresh: boolean): Promise<void> {
    const g = ++this.gen;
    const s = this.api.state;
    if (s.chapter > CHAPTERS.length) {
      this.phase = 'ended';
      this.api.objectiveChanged(null, null);
      return;
    }
    const ch = this.chapter!;
    if (fresh || s.objective === 0) {
      s.season = ch.season;
      this.api.setEnv({ season: ch.season });
      await this.api.chapterCard(ch);
      if (g !== this.gen) return;
    }
    await this.startObjective();
  }

  private nextValidIndex(from: number): number {
    const ch = this.chapter;
    if (!ch) return -1;
    for (let i = from; i < ch.objectives.length; i++) {
      const o = ch.objectives[i];
      if (!o.when || o.when(this.api.state)) return i;
    }
    return -1;
  }

  private async startObjective(): Promise<void> {
    const g = this.gen;
    const s = this.api.state;
    const idx = this.nextValidIndex(s.objective);
    if (idx < 0) return this.finishChapter();
    s.objective = idx;
    const o = this.chapter!.objectives[idx];
    this.obj = o;
    this.phase = 'busy';
    this.stage = 0;
    this.forced = false;
    this.outside = 0;
    this.api.objectiveChanged(o, this.chapter);
    this.api.progress(idx, this.chapter!.objectives.length);
    if (o.setup) {
      if (o.setup.season) s.season = o.setup.season;
      this.api.setEnv(o.setup);
      if (o.setup.spawnAt) this.api.teleport(resolvePlace(o.setup.spawnAt));
    }
    if (o.as && this.api.activeChar() !== o.as) {
      unlock(s, o.as);
      await this.api.switchTo(o.as);
      if (g !== this.gen) return;
    }
    if (o.intro) await this.runDialog(o.intro);
    if (g !== this.gen) return;
    this.activate(o);
    this.phase = 'active';
  }

  private activate(o: Objective): void {
    const api = this.api;
    api.prompt(null);
    api.timer(null);
    switch (o.kind) {
      case 'goto':
      case 'cutscene':
        api.markers([resolvePlace(o.at)]);
        break;
      case 'talk': {
        const at = resolvePlace(o.at);
        api.placeNpc(o.npc, at);
        api.markers([at]);
        break;
      }
      case 'fight':
        api.markers([resolvePlace(o.at)]);
        break;
      case 'interact': {
        this.remaining = this.resolveSpots(o.spots).slice();
        this.totalSpots = this.remaining.length;
        if (o.what === 'rumor') this.remaining.forEach((p) => api.placeNpc('villager', p, 'phone'));
        if (o.what === 'goat') api.placeNpc('villager', this.remaining[0], 'goat');
        if (o.what === 'relief') api.spawnVehicle('van', [-52, -46]);
        if (o.what === 'visit')
          for (const v of VISIT_SPOTS) {
            if (v.kind === 'hug') api.placeNpc('elder', v.at, 'greet');
            else if (v.kind === 'handshake') api.placeNpc('krishok', v.at, 'greet');
            else for (const [dx, dz] of [[0, 0], [1.1, 0.5], [-1.0, 0.7]]) api.placeNpc('boy', [v.at[0] + dx, v.at[1] + dz], 'greet');
          }
        api.markers(this.remaining);
        if (o.timeLimit) this.timeLeft = o.timeLimit;
        api.progress(0, this.totalSpots);
        break;
      }
      case 'drive':
        api.spawnVehicle(o.vehicle, resolvePlace(o.start));
        api.markers([resolvePlace(o.start)]);
        this.route = o.route.map(resolvePlace);
        this.routeIdx = 0;
        break;
      case 'escape':
        api.startChase();
        api.markers([resolvePlace(o.to)]);
        this.timeLeft = o.time;
        api.music('tension');
        break;
      case 'follow':
        this.route = o.route.map(resolvePlace);
        api.startProcession(this.route);
        api.markers([]);
        break;
      case 'minigame':
        api.markers([resolvePlace(o.at)]);
        break;
    }
  }

  resolveSpots(spots: 'posters' | 'rumors' | 'projects' | 'relief' | 'visit' | Place[]): V2[] {
    const s = this.api.state;
    if (spots === 'posters') {
      const out: V2[] = [];
      for (let w = 1; w <= 9; w++) if (!s.postersPlaced.includes(w)) out.push(posterSpot(w));
      return out;
    }
    if (spots === 'rumors') return RUMOR_SPOTS;
    if (spots === 'visit') return VISIT_SPOTS.map((v) => v.at);
    if (spots === 'relief') return RELIEF_WARDS.map((w) => [WARD_HUBS[w - 1][0] + 4, WARD_HUBS[w - 1][1] + 4] as V2);
    if (spots === 'projects') {
      const projects = this.pendingProjects();
      if (projects.length === 0) return [[LOC.upOffice[0] + 6, LOC.upOffice[1] + 6]];
      const seen = new Set<string>();
      const out: V2[] = [];
      for (const p of projects) {
        const spot = PROJECT_SPOTS[p];
        const key = spot.join(',');
        if (spot && !seen.has(key)) {
          seen.add(key);
          out.push(spot);
        }
      }
      return out;
    }
    return spots.map(resolvePlace);
  }

  private pendingProjects(): string[] {
    const s = this.api.state;
    if (!s.budget) return [];
    return budgetProjects(s.budget).filter((p) => p !== 'relief' && !s.built.includes(p));
  }

  /** Per-frame update. */
  update(dt: number): void {
    if (this.phase !== 'active' || !this.obj) return;
    const o = this.obj;
    const api = this.api;
    const p = api.playerPos();
    const near = (q: V2, r: number) => (q[0] - p.x) ** 2 + (q[1] - p.z) ** 2 < r * r;

    switch (o.kind) {
      case 'goto':
        if (this.forced || near(resolvePlace(o.at), o.r ?? 6)) this.run(async () => {
          if (o.arrive) await this.runDialog(o.arrive);
        });
        break;
      case 'cutscene':
        if (this.forced || near(resolvePlace(o.at), 14)) this.run(async () => {
          await this.runDialog(o.dialog, resolvePlace(o.at));
          if (o.id === 'c7_verdict') await this.verdict();
        });
        break;
      case 'talk': {
        const at = resolvePlace(o.at);
        const close = near(at, 3.6);
        api.prompt(close ? 'talk' : null);
        if (this.forced || (close && api.consumeInteract())) this.run(async () => {
          api.prompt(null);
          if (o.id === 'c6_promises') await this.promiseReview();
          else await this.runDialog(o.dialog, at);
        });
        break;
      }
      case 'fight': {
        const at = resolvePlace(o.at);
        if (this.stage === 0 && (this.forced || near(at, 16))) {
          this.stage = 1;
          this.phase = 'busy';
          (async () => {
            if (o.arrive) await this.runDialog(o.arrive, at);
            api.spawnFight(at, o.enemies, o.allies ?? 0, !!o.boss);
            api.music('tension');
            api.markers([]);
            this.phase = 'active';
            this.stage = 2;
          })();
        } else if (this.stage === 2) {
          api.progress(o.enemies + (o.boss ? 1 : 0) - api.enemiesLeft(), o.enemies + (o.boss ? 1 : 0));
          if (this.forced || api.enemiesLeft() === 0) this.run(async () => {
            api.endFight();
            api.music(null);
          });
        }
        break;
      }
      case 'interact':
        this.tickInteract(o, dt, near);
        break;
      case 'drive': {
        const inV = api.inVehicle() === o.vehicle;
        if (this.stage === 0) {
          api.prompt(null);
          if (inV || this.forced) {
            this.stage = 1;
            if (o.music) api.music(o.music);
            api.markers([this.route[0]]);
            api.checkpoint(this.route[0]);
          }
        } else {
          if (this.forced) this.routeIdx = this.route.length;
          else if (near(this.route[this.routeIdx], 8)) {
            this.routeIdx++;
            api.interactFx('checkpoint', this.route[this.routeIdx - 1]);
            if (this.routeIdx < this.route.length) {
              api.markers([this.route[this.routeIdx]]);
              api.checkpoint(this.route[this.routeIdx]);
            }
          }
          api.progress(this.routeIdx, this.route.length);
          if (this.routeIdx >= this.route.length) this.run(async () => {
            api.checkpoint(null);
            api.music(null);
          });
        }
        break;
      }
      case 'escape': {
        this.timeLeft -= dt;
        api.timer(this.timeLeft);
        const got = api.caught() || this.timeLeft <= 0;
        if (this.forced || near(resolvePlace(o.to), 9)) this.run(async () => {
          api.stopChase();
          api.timer(null);
          api.music(null);
          this.api.state.flags.escaped = true;
          api.toast(T('পালাতে পেরেছো! কিন্তু সুমনের দলের কয়েকজন ধরা পড়েছে।', 'You got away! But some of Sumon\'s boys were caught.'));
        });
        else if (got) this.run(async () => {
          api.stopChase();
          api.timer(null);
          api.music(null);
          this.api.state.flags.caught = true;
          this.api.state.arrests++;
          await api.caughtSequence();
        });
        break;
      }
      case 'follow': {
        const lp = api.leaderPos();
        if (lp && !near(lp, o.radius)) {
          this.outside += dt;
          if (this.outside > 0.2) api.prompt('follow');
        } else {
          this.outside = 0;
          api.prompt(null);
        }
        if (lp) api.markers([lp]);
        if (this.forced || api.processionDone()) this.run(async () => {
          api.prompt(null);
          api.stopProcession();
        });
        break;
      }
      case 'minigame': {
        const at = resolvePlace(o.at);
        const close = near(at, 5);
        api.prompt(close ? 'start' : null);
        if (this.forced || (close && api.consumeInteract())) this.run(async () => {
          api.prompt(null);
          api.markers([]);
          await this.runMinigame(o.game, !!o.hard);
        });
        break;
      }
    }
  }

  private tickInteract(o: Extract<Objective, { kind: 'interact' }>, dt: number, near: (q: V2, r: number) => boolean): void {
    const api = this.api;
    if (o.timeLimit) {
      this.timeLeft -= dt;
      api.timer(this.timeLeft);
      if (this.timeLeft <= 0) {
        api.toast(T('সময় শেষ! আবার চেষ্টা করো।', 'Out of time! Try again.'));
        this.remaining = this.resolveSpots(o.spots).slice();
        this.timeLeft = o.timeLimit;
        api.markers(this.remaining);
        api.progress(0, this.totalSpots);
        return;
      }
    }
    if (this.forced) {
      while (this.remaining.length) this.completeSpot(o, 0);
    } else {
      const i = this.remaining.findIndex((q) => near(q, o.what === 'relief' ? 6 : 3.4));
      const visitKind = o.what === 'visit' && i >= 0 ? VISIT_SPOTS.find((v) => v.at[0] === this.remaining[i][0] && v.at[1] === this.remaining[i][1])?.kind : undefined;
      api.prompt(i >= 0 ? visitKind ?? o.what : null);
      if (i >= 0 && api.consumeInteract()) {
        if (o.what === 'visit' && visitKind) {
          const spot = this.remaining[i];
          this.completeSpot(o, i);
          this.phase = 'busy';
          api.prompt(null);
          (api.greet ? api.greet(visitKind, spot) : Promise.resolve()).then(() => {
            this.phase = 'active';
            if (this.remaining.length === 0) this.finishInteract(o);
          });
          return;
        }
        if (o.what === 'rumor') {
          const spot = this.remaining[i];
          const ri = RUMOR_SPOTS.findIndex((r) => r[0] === spot[0] && r[1] === spot[1]);
          this.completeSpot(o, i);
          this.phase = 'busy';
          api.lines(RUMOR_TALK[Math.max(0, ri)], spot).then(() => {
            this.phase = 'active';
            if (this.remaining.length === 0) this.finishInteract(o);
          });
          return;
        }
        this.completeSpot(o, i);
      }
    }
    if (this.remaining.length === 0) this.finishInteract(o);
  }

  private finishInteract(o: Extract<Objective, { kind: 'interact' }>): void {
    this.run(async () => {
      this.api.timer(null);
      if (o.what === 'bed') {
        this.api.interactFx('sleep', [0, 0]);
      }
    });
  }

  private completeSpot(o: Extract<Objective, { kind: 'interact' }>, i: number): void {
    const api = this.api;
    const s = api.state;
    const spot = this.remaining.splice(i, 1)[0];
    if (o.what === 'poster') {
      for (let w = 1; w <= 9; w++) {
        const ps = posterSpot(w);
        if (ps[0] === spot[0] && ps[1] === spot[1] && !s.postersPlaced.includes(w)) s.postersPlaced.push(w);
      }
    }
    if (o.what === 'inaugurate') {
      const projects = this.pendingProjects();
      let any = false;
      for (const p of projects) {
        const ps = PROJECT_SPOTS[p];
        if (ps[0] === spot[0] && ps[1] === spot[1]) {
          s.built.push(p);
          api.build(p);
          any = true;
        }
      }
      if (!any && projects.length === 0) {
        s.flags.emptyPlaque = true;
        applyEffects(s, { sotota: -4, astha: -4 });
        api.toast(T('প্রকল্প নেই, শুধু ফলক উন্মোচন! মানুষ হাসছে।', 'No project, just a plaque unveiled! People are laughing.'));
      }
    }
    if (o.what === 'goat') api.build('goatSaved');
    api.interactFx(o.what, spot);
    api.markers(this.remaining);
    api.progress(this.totalSpots - this.remaining.length, this.totalSpots);
  }

  private async runMinigame(id: MinigameId, hard: boolean): Promise<void> {
    const api = this.api;
    const s = api.state;
    if (id === 'count') {
      const recount = !!s.flags.needRecount && !s.flags.recountDone;
      let v = computeVotes(s);
      if (recount) {
        // Fake ballots stuffed by Kalu's men are thrown out in the recount.
        const fake = Math.max(600, v.kalu - v.rahim + 120);
        v = { ...v, kalu: Math.max(0, v.kalu - fake) };
        s.flags.recountDone = true;
        s.flags.needRecount = false;
      }
      s.votes = v;
      await api.showResult(v, recount);
      if (!recount && v.rahim <= v.kalu) s.flags.needRecount = true;
      else s.flags.won = true;
      return;
    }
    const r = this.forced ? fakeResult(id) : await api.minigame(id, hard);
    if (id === 'speech') {
      const sc = r.score ?? 0.5;
      applyEffects(s, { astha: Math.round(sc * 14) - 2 });
      if (sc >= 0.7) s.flags.speechGreat = true;
    } else if (id === 'live') {
      applyEffects(s, { astha: Math.round((r.score ?? 0.5) * 6) });
    } else if (id === 'budget' && r.budget) {
      s.budget = r.budget;
      applyEffects(s, budgetFx(r.budget));
      for (const p of budgetProjects(r.budget)) if (p !== 'relief') api.build(`site_${p}`);
    } else if (id === 'stealth') {
      if (r.caught) s.flags.docsCaught = true;
      else s.flags.docsHidden = true;
    }
  }

  private async promiseReview(): Promise<void> {
    const s = this.api.state;
    const lines: Line[] = [];
    const built = s.built;
    const names: Record<string, [string, string, Speaker]> = {
      road: ['পাকা রাস্তা', 'the paved road', 'krishok'],
      school: ['স্কুলের চাল', 'the school roof', 'nani'],
      bridge: ['নতুন সেতু', 'the new bridge', 'jele'],
      tubewell: ['নিরাপদ নলকূপ', 'safe tube-wells', 'teacher'],
    };
    lines.push({ s: 'krishok', bn: 'চেয়ারম্যান সাহেব, ভোটের আগে যা কইছিলেন, সব মনে আছে তো?', en: 'Chairman Saheb, you remember everything you said before the vote, right?', v: 'c6_promises_0' });
    let kept = 0;
    let broken = 0;
    for (const p of s.promises) {
      const n = names[p];
      if (!n) continue;
      const ok = built.includes(p) || (p === 'road' && built.includes('roadCheap'));
      if (ok) {
        kept++;
        lines.push({ s: n[2], bn: `${n[0]} হইছে! কথা রাখছেন, চেয়ারম্যান সাহেব।`, en: `${cap(n[1])} is done! You kept your word, Chairman Saheb.` });
      } else {
        broken++;
        lines.push({ s: n[2], bn: `${n[0]} কই গেলো? ভোটের আগে তো কথা দিছিলেন!`, en: `Where is ${n[1]}? You promised before the vote!` });
      }
    }
    if (s.promises.length === 0) lines.push({ s: 'hashem', bn: 'আপনে তো বেশি কথা দেন নাই, তাই কেউ রাগও করে নাই। চালাক মানুষ!', en: 'You didn\'t promise much, so nobody\'s angry. Clever man!' });
    if (built.includes('roadCheap')) lines.push({ s: 'krishok', bn: 'রাস্তা তো হইলো, কিন্তু এক বর্ষাতেই গর্ত! মাছ চাষ করা যাইবো।', en: 'The road came, but one monsoon and it\'s full of potholes! We can farm fish in them.' });
    lines.push({ s: 'rahim', bn: kept >= broken ? 'যা বলেছি, চেষ্টা করেছি। বাকিটাও হবে, হিসাব দেয়ালে টাঙানো আছে।' : 'আমি দুঃখিত। কথা বেশি দিয়েছি, কাজ কম করেছি। সামনে শুধরে নিবো।',
      en: kept >= broken ? 'I tried to do what I said. The rest will come, the accounts are on the wall.' : 'I\'m sorry. I promised too much and did too little. I\'ll do better.' });
    applyEffects(s, { astha: kept * 5 - broken * 6, sotota: broken > kept ? 2 : 3 });
    await this.api.lines(lines, [0, 10]);
  }

  private async verdict(): Promise<void> {
    const s = this.api.state;
    const id = decideEnding(s);
    s.ending = id;
    await this.api.ending(id, ENDING_LINES[id]);
  }

  private async runDialog(d: Dialog, at?: V2): Promise<void> {
    const s = this.api.state;
    const choice = await this.api.dialog(atDialog(d, at));
    if (d.choices && choice >= 0) {
      const c = d.choices[choice];
      applyEffects(s, c.fx);
      c.flags?.forEach((f) => (s.flags[f] = true));
      if (c.promise && !s.promises.includes(c.promise)) s.promises.push(c.promise);
      if (c.reply) await this.api.lines(c.reply, at);
    }
    if (d.after) await this.api.lines(d.after, at);
  }

  private run(fn: () => Promise<void>): void {
    if (this.phase !== 'active') return;
    this.phase = 'busy';
    const o = this.obj!;
    const g = this.gen;
    fn().then(() => {
      if (g === this.gen) void this.complete(o);
    });
  }

  private async complete(o: Objective): Promise<void> {
    const g = this.gen;
    const api = this.api;
    const s = api.state;
    api.markers([]);
    api.prompt(null);
    if (o.outro) await this.runDialog(o.outro);
    if (g !== this.gen) return;
    const d = o.done;
    if (d) {
      applyEffects(s, d.fx);
      d.flags?.forEach((f) => (s.flags[f] = true));
      d.unlock?.forEach((c) => unlock(s, c));
      d.build?.forEach((b) => api.build(b));
      if (d.time !== undefined) {
        if (d.time < s.timeOfDay) s.day++;
        s.timeOfDay = d.time;
        api.setEnv({ time: d.time });
      }
      if (d.note && !s.notesSeen.includes(d.note)) {
        s.notesSeen.push(d.note);
        await api.note(d.note);
        if (g !== this.gen) return;
      }
    }
    if (o.as) unlock(s, o.as);
    api.clearStoryNpcs();
    s.objective++;
    api.save();
    if (s.ending) {
      s.chapter = CHAPTERS.length + 1;
      s.objective = 0;
      this.phase = 'ended';
      this.obj = null;
      api.objectiveChanged(null, null);
      api.save();
      return;
    }
    await this.startObjective();
  }

  private async finishChapter(): Promise<void> {
    const g = this.gen;
    const s = this.api.state;
    s.chapter++;
    s.objective = 0;
    s.day++;
    this.api.save();
    if (s.chapter > CHAPTERS.length) {
      this.phase = 'ended';
      this.obj = null;
      this.api.objectiveChanged(null, null);
      return;
    }
    const ch = this.chapter!;
    s.season = ch.season;
    this.api.setEnv({ season: ch.season });
    await this.api.chapterCard(ch);
    if (g !== this.gen) return;
    await this.startObjective();
  }

  /** Debug / test hook: complete the current objective through the normal completion path. */
  forceComplete(): void {
    this.forced = true;
  }

  /** Jump to a chapter start (chapter select for unlocked chapters). */
  async jumpTo(chapter: number): Promise<void> {
    const s = this.api.state;
    s.chapter = chapter;
    s.objective = 0;
    s.ending = null;
    this.phase = 'busy';
    this.obj = null;
    await this.begin(true);
  }
}

function atDialog(d: Dialog, at?: V2): Dialog & { at?: V2 } {
  return at ? { ...d, at } : d;
}
function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function fakeResult(id: MinigameId): MinigameResult {
  if (id === 'budget')
    return { ok: true, budget: { road: 2_500_000, bridge: 3_000_000, tubewell: 1_000_000, school: 1_500_000, relief: 2_000_000, pocket: 0 } };
  if (id === 'stealth') return { ok: true, caught: false };
  return { ok: true, score: 0.8 };
}
