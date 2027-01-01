// Story mini-games and side missions. Each runs as an async loop on top of the live 3D world.
import * as THREE from 'three';
import { getLang, num, taka, tr } from '../core/i18n';
import type { Input } from '../core/input';
import type { Audio } from '../audio/audio';
import type { UI } from '../ui/hud';
import type { Population } from './npcs';
import type { CameraRig } from './camera';
import type { World } from '../world/world';
import type { Particles } from './particles';
import type { Actor } from '../entities/actor';
import { PRESETS } from '../entities/humanoid';
import { BUDGET_TOTAL, WARD_VOTERS, type Budget, type GameState } from './state';
import type { MinigameResult } from './director';
import { LOC, VILLAGES, type V2 } from '../data/map';
import { groundAt } from '../world/height';
import type { Vehicle } from '../entities/vehicle';
import { icon } from '../ui/icons';

export interface Host {
  ui: UI;
  input: Input;
  audio: Audio;
  pop: Population;
  cam: CameraRig;
  world: World;
  fx: Particles;
  state: GameState;
  scene: THREE.Scene;
  player(): Actor;
  frame(): Promise<number>;
  setControls(on: boolean): void;
  teleport(p: V2): void;
  mountPlayer(v: Vehicle): void;
  dismount(): void;
  checkpoint(p: V2 | null): void;
  hitstop(s: number): void;
  markers(p: V2[]): void;
}

const L = (bn: string, en: string) => (getLang() === 'bn' ? bn : en);
const shuffle = <T,>(a: T[]): T[] => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

async function wait(h: Host, secs: number): Promise<void> {
  let t = 0;
  while (t < secs) t += await h.frame();
}

// ───────────────────────── Facebook live ─────────────────────────
const LIVE_Q = [
  { q: ['রহিম ভাই কি আসলেই দশটা বাড়ির মালিক?', 'Does Rahim really own ten houses?'], good: ['না, এটা এডিট করা ছবি। আসল কাগজ দেখাচ্ছি।', 'No, it\'s an edited photo. Here are the real papers.'], bad: ['যে বলছে সে নিজেই চোর!', 'Whoever says it is a thief!'] },
  { q: ['রাস্তা কবে হবে?', 'When will the road be built?'], good: ['বাজেট পাশ হলে, হিসাব সবাই দেখতে পাবেন।', 'Once the budget passes, and everyone can see the accounts.'], bad: ['কালকেই! ইনশাআল্লাহ পরশু!', 'Tomorrow! God willing, the day after!'] },
  { q: ['চা ফ্রি কবে থেকে?', 'When is tea free?'], good: ['চা ফ্রি না, কিন্তু আড্ডা সবসময় ফ্রি!', 'Tea isn\'t free, but the adda always is!'], bad: ['ভোট দিলে সারাজীবন ফ্রি!', 'Vote and it\'s free for life!'] },
  { q: ['আপু আপনার ফোন কোন মডেল?', 'Apu which phone model is that?'], good: ['ফোন না, প্রশ্ন করেন ইউনিয়নের কাজ নিয়ে!', 'Not the phone, ask about the union\'s work!'], bad: ['আইফোন ৫০ প্রো ম্যাক্স আল্ট্রা!', 'iPhone 50 Pro Max Ultra!'] },
  { q: ['নারীদের জন্য কী করবেন?', 'What will you do for women?'], good: ['নিরাপদ রাস্তা, আলো আর সংরক্ষিত আসনের সদস্যদের সাথে কাজ।', 'Safe roads, street lights, and working with the reserved-seat members.'], bad: ['সবাইকে একটা করে শাড়ি!', 'A sari for everyone!'] },
  { q: ['কালু ভাই বলে আপনি শহুরে, গ্রাম চেনেন না', 'Kalu Bhai says you\'re a city guy who doesn\'t know the village'], good: ['আমি এই পুকুরে সাঁতার শিখেছি। চলুন পুকুরপাড়ে দেখা করি।', 'I learned to swim in this pond. Let\'s meet by it.'], bad: ['কালু তো ছাগল চেনে না!', 'Kalu can\'t even tell a goat apart!'] },
];
const LIVE_CHATTER = [
  ['লাভ রিঅ্যাক্ট দিলাম ❤️', 'Sent a love react ❤️'], ['নিজামপুর জিন্দাবাদ!', 'Long live Nijampur!'], ['আপু ক্যামেরা ঘুরান', 'Apu turn the camera'], ['ফার্স্ট কমেন্ট!', 'First comment!'],
  ['বাজারে আজ ইলিশের দাম কত?', 'What\'s the hilsa price today?'], ['হাশেম মামার চা সেরা', 'Hashem Mama\'s tea is the best'], ['লাইক দিয়ে গেলাম', 'Liked'], ['রহিম ভাই সালাম', 'Salaam Rahim bhai'],
  ['শেয়ার দিলাম ৩ গ্রুপে', 'Shared in 3 groups'], ['ভুয়া ভুয়া 😂', 'Fake fake 😂'], ['নেট স্লো, পরে দেখবো', 'Net is slow, will watch later'],
];

export async function liveStream(h: Host, hard: boolean): Promise<MinigameResult> {
  const me = h.player();
  me.holdPose = 'phone';
  me.setProp('phone');
  h.setControls(false);
  const phone = h.ui.overlay('phone', `<div class="live"><b>LIVE</b><span class="v">${icon('eye', 15)} 0</span></div><div class="comments"></div><div class="row" style="margin:0;gap:6px"></div>`);
  const comments = phone.querySelector('.comments') as HTMLElement;
  const row = phone.querySelector('.row') as HTMLElement;
  const vEl = phone.querySelector('.v') as HTMLElement;
  const top = h.ui.overlay('panel mg mg-top', `<div class="title2">${L('মিতুর ফেসবুক লাইভ', 'Mitu\'s Facebook Live')}</div><div style="font-size:14px">${L('প্রশ্ন এলে সৎ ও ভদ্র উত্তর বাছো (১ / ২)। গালাগালি করলে দর্শক কমে।', 'When a question appears pick the honest, polite answer (1 / 2). Insults lose viewers.')}</div>`);
  let viewers = 40;
  let right = 0;
  const qs = shuffle([...LIVE_Q]).slice(0, hard ? 5 : 3);
  const dur = hard ? 40 : 30;
  let t = 0;
  let nextChat = 0;
  let qi = 0;
  let nextQ = 4;
  let pending: { good: number; deadline: number } | null = null;
  void h.audio.voice('meme_live');
  const addComment = (txt: string, cls = '') => {
    const d = document.createElement('div');
    d.className = cls;
    d.innerHTML = txt; // static game text and icons only
    comments.appendChild(d);
    while (comments.children.length > 7) comments.firstChild?.remove();
  };
  while (t < dur || pending) {
    const dt = await h.frame();
    t += dt;
    // selfie camera in front of the streamer
    const p = new THREE.Vector3(me.x + Math.sin(me.yaw) * 1.3, me.y + 1.65, me.z + Math.cos(me.yaw) * 1.3);
    h.cam.cine(p, new THREE.Vector3(me.x, me.y + 1.55, me.z));
    nextChat -= dt;
    if (nextChat < 0) {
      nextChat = 0.7 + Math.random() * 0.8;
      const c = LIVE_CHATTER[Math.floor(Math.random() * LIVE_CHATTER.length)];
      addComment(getLang() === 'bn' ? c[0] : c[1]);
      viewers += Math.round(Math.random() * 12);
    }
    if (!pending && qi < qs.length && t > nextQ) {
      const q = qs[qi++];
      addComment(`${icon('question', 15)} ${getLang() === 'bn' ? q.q[0] : q.q[1]}`, 'q');
      const good = Math.random() < 0.5 ? 0 : 1;
      const opts = good === 0 ? [q.good, q.bad] : [q.bad, q.good];
      row.innerHTML = '';
      opts.forEach((o, i) => {
        const b = document.createElement('button');
        b.className = 'btn';
        b.style.cssText = 'font-size:12px;min-height:40px;padding:6px 8px;text-align:left;width:100%';
        b.innerHTML = `<span class="key" style="min-width:20px;height:20px;font-size:11px">${i + 1}</span> ${getLang() === 'bn' ? o[0] : o[1]}`;
        b.onclick = () => answer(i);
        row.appendChild(b);
      });
      pending = { good, deadline: t + (hard ? 6 : 8) };
    }
    const answer = (i: number) => {
      if (!pending) return;
      if (i === pending.good) {
        right++;
        viewers += 180 + Math.round(Math.random() * 120);
        addComment(`${icon('check', 15)} ${L('সঠিক উত্তর! দর্শক বাড়ছে', 'Good answer! Viewers rising')}`);
        h.audio.sfx('coin');
      } else {
        viewers = Math.max(10, viewers - 150);
        addComment(`${icon('down', 15)} ${L('দর্শক বিরক্ত', 'Viewers annoyed')}`);
        h.audio.sfx('boo', 0.5);
      }
      pending = null;
      row.innerHTML = '';
      nextQ = t + 4 + Math.random() * 2;
    };
    if (pending) {
      if (h.input.consume('choice1')) answer(0);
      else if (h.input.consume('choice2')) answer(1);
      else if (t > pending.deadline) answer(-1);
    }
    vEl.innerHTML = `${icon('eye', 15)} ${num(viewers)}`;
  }
  phone.remove();
  top.remove();
  me.holdPose = null;
  me.setProp(null);
  h.cam.release();
  h.setControls(true);
  const score = Math.min(1, (right / qs.length) * 0.75 + Math.min(1, viewers / 1500) * 0.25);
  h.ui.toast(L(`লাইভ শেষ! ${num(viewers)} জন দেখেছে`, `Live ended! ${viewers} viewers`));
  return { ok: true, score };
}

// ───────────────────────── Speech ─────────────────────────
const SPEECH_ROUNDS: { good: string[]; gaffe: string }[] = [
  { good: ['sp_road', 'sp_water'], gaffe: 'sp_gaffe1' },
  { good: ['sp_school', 'sp_youth'], gaffe: 'sp_gaffe2' },
  { good: ['sp_honest', 'sp_together'], gaffe: 'sp_gaffe3' },
  { good: ['sp_water', 'sp_honest'], gaffe: 'sp_gaffe1' },
  { good: ['sp_youth', 'sp_road'], gaffe: 'sp_gaffe2' },
  { good: ['sp_together', 'sp_school'], gaffe: 'sp_gaffe3' },
];
import { SPEECH } from '../data/cast';

export async function speech(h: Host): Promise<MinigameResult> {
  const me = h.player();
  const stagePos: V2 = [LOC.stage[0], LOC.stage[1] + 1.6];
  h.teleport(stagePos);
  me.y = groundAt(stagePos[0], stagePos[1]) + 1.4;
  me.yaw = 0;
  me.state = 'scripted';
  h.setControls(false);
  let mood = 0.35;
  const panel = h.ui.overlay('panel mg mg-bottom', '');
  const topP = h.ui.overlay('panel mg mg-top', `<div class="title2">${L('জনতার মন', 'Crowd mood')}</div><div class="meterbar" style="margin-top:6px"><i style="width:35%"></i></div>`);
  const moodBar = topP.querySelector('i') as HTMLElement;
  for (let r = 0; r < SPEECH_ROUNDS.length; r++) {
    const round = SPEECH_ROUNDS[r];
    const opts = shuffle([...round.good.map((id) => ({ id, good: true })), { id: round.gaffe, good: false }]);
    let pick = -1;
    panel.innerHTML = `<div class="title2">${L(`ভাষণ · ধাপ ${num(r + 1)}/${num(6)}`, `Speech · part ${r + 1}/6`)}</div><div class="opt-grid">${opts
      .map((o, i) => {
        const b = SPEECH.find((s) => s.id === o.id)!;
        return `<button class="btn" data-i="${i}"><span class="key">${i + 1}</span> ${tr(b)}</button>`;
      })
      .join('')}</div>`;
    panel.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => (pick = +(b as HTMLElement).dataset.i!)));
    let t = 0;
    while (pick < 0) {
      const dt = await h.frame();
      t += dt;
      const cp = new THREE.Vector3(me.x + Math.sin(t * 0.2) * 2, me.y + 2.2, me.z + 7);
      h.cam.cine(cp, new THREE.Vector3(me.x, me.y + 1.5, me.z));
      me.anim.pose = 'idle';
      for (let i = 0; i < 3; i++) if (h.input.consume(`choice${i + 1}` as 'choice1')) pick = i;
      if (t > 14) pick = Math.floor(Math.random() * 3);
    }
    const o = opts[pick];
    // timing bar for emphasis
    panel.innerHTML = `<div class="title2">${L('জোর দিয়ে বলো! সবুজ অংশে E / ক্লিক', 'Deliver with punch! Hit E / click in the green')}</div><div class="meterbar" style="height:22px;margin-top:8px"><div class="zone" style="left:42%;width:16%"></div><div class="cursor"></div></div>`;
    const cur = panel.querySelector('.cursor') as HTMLElement;
    let hit = -1;
    let ct = 0;
    const click = () => (hit = ct);
    panel.addEventListener('pointerdown', click);
    let pos = 0;
    while (hit < 0 && ct < 3) {
      const dt = await h.frame();
      ct += dt;
      pos = (Math.sin(ct * 3.2 - Math.PI / 2) + 1) / 2;
      cur.style.left = `${pos * 100}%`;
      if (h.input.consume('interact') || h.input.consume('jump') || h.input.consume('punch')) hit = ct;
    }
    panel.removeEventListener('pointerdown', click);
    const perfect = hit >= 0 && pos > 0.42 && pos < 0.58;
    panel.innerHTML = `<div class="title2">${perfect ? L('দারুণ জোর!', 'Powerful!') : L('ঠিক আছে', 'Okay')}</div>`;
    me.anim.pose = 'talk';
    me.holdPose = 'talk';
    const dur = await h.audio.voice(o.id);
    const speechT = Math.max(2.5, dur);
    let st = 0;
    while (st < speechT) {
      const dt = await h.frame();
      st += dt;
      h.cam.cine(new THREE.Vector3(me.x - 3, me.y + 1.9, me.z + 4), new THREE.Vector3(me.x, me.y + 1.6, me.z));
    }
    me.holdPose = null;
    if (o.good) {
      mood = Math.min(1, mood + (perfect ? 0.16 : 0.1));
      h.audio.sfx('cheer');
      if (r % 2 === 0) void h.audio.voice('crowd_chant', { interrupt: false, vol: 0.8 });
      for (const c of h.pop.crowd) c.holdPose = c.holdPose === 'flag' ? 'flag' : 'cheer';
      h.fx.emit('petal', me.x, me.y + 3, me.z + 6, 40, 4);
    } else {
      mood = Math.max(0, mood - 0.12);
      h.audio.sfx('boo');
      void h.audio.voice('crowd_boo', { interrupt: false, vol: 0.7 });
      h.ui.toast(L('জনতা হাসছে! বাস্তবসম্মত কথা বলো।', 'The crowd is laughing! Say something realistic.'));
    }
    moodBar.style.width = `${Math.round(mood * 100)}%`;
    await wait(h, 0.8);
  }
  panel.remove();
  topP.remove();
  h.cam.release();
  me.state = 'normal';
  h.setControls(true);
  h.teleport([LOC.stage[0] + 7.5, LOC.stage[1] + 4]);
  return { ok: true, score: mood };
}

// ───────────────────────── Budget ─────────────────────────
export async function budget(h: Host): Promise<MinigameResult> {
  h.setControls(false);
  const cats: Array<[keyof Budget, string, string, string]> = [
    ['road', 'পাকা রাস্তা', 'Paved road', L('২০ লাখে ভালো রাস্তা, ৮ লাখে জোড়াতালি', '20 lakh builds it well, 8 lakh is a patch job')],
    ['bridge', 'নতুন সেতু', 'New bridge', L('২৫ লাখ লাগবে', 'Needs 25 lakh')],
    ['tubewell', 'নিরাপদ নলকূপ', 'Safe tube-wells', L('৬ লাখে ৯ ওয়ার্ডে', '6 lakh covers 9 wards')],
    ['school', 'স্কুলের চাল', 'School roof', L('১০ লাখ', '10 lakh')],
    ['relief', 'বন্যা ত্রাণ মজুদ', 'Flood relief stock', L('১০ লাখ রাখলে বন্যায় সুবিধা', '10 lakh helps in the flood')],
    ['pocket', 'চেয়ারম্যানের "বিশেষ তহবিল"', 'Chairman\'s "special fund"', L('এটা আসলে নিজের পকেট…', 'This is actually your own pocket…')],
  ];
  const b: Budget = { road: 2_000_000, bridge: 2_500_000, tubewell: 600_000, school: 1_000_000, relief: 1_000_000, pocket: 2_900_000 };
  const html = `<h2>${L('এক কোটি টাকার বাজেট', 'The one-crore budget')}</h2><p class="meta">${L('অধ্যায় ৬ · উন্মুক্ত বাজেট সভা', 'Chapter 6 · Open budget meeting')}</p>
  <p style="font-size:15px;color:var(--ink-dim)">${L('প্রতিটা খাতে টাকা দাও। বাকি টাকা শূন্য হলে পাশ করো। গ্রামবাসী নোটিশ বোর্ডে সব দেখবে।', 'Allocate every taka. When nothing is left, pass it. Villagers will read it on the notice board.')}</p>
  ${cats.map(([k, bn, en, hint]) => `<div class="budget-row"><div><b>${getLang() === 'bn' ? bn : en}</b><div style="font-size:12px;color:var(--ink-dim)">${hint}</div></div><input type="range" min="0" max="5000000" step="100000" data-k="${k}" value="${b[k]}"/><div class="amt" data-a="${k}"></div></div>`).join('')}
  <div class="budget-row" style="border-top:1px solid var(--line)"><b>${L('বাকি', 'Remaining')}</b><span></span><div class="amt rem"></div></div>`;
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  const m = document.createElement('div');
  m.className = 'panel modal';
  m.style.width = 'min(640px,100%)';
  m.innerHTML = html + `<div class="row"><button class="btn primary" data-ok>${L('বাজেট পাশ', 'Pass budget')}</button><button class="btn" data-auto>${L('বাকি টাকা ত্রাণে দাও', 'Put remainder into relief')}</button></div>`;
  wrap.appendChild(m);
  h.ui.root.appendChild(wrap);
  const refresh = () => {
    let sum = 0;
    for (const [k] of cats) {
      sum += b[k];
      (m.querySelector(`[data-a="${k}"]`) as HTMLElement).textContent = taka(b[k]);
    }
    const rem = BUDGET_TOTAL - sum;
    const r = m.querySelector('.rem') as HTMLElement;
    r.textContent = taka(Math.abs(rem)) + (rem < 0 ? L(' বেশি!', ' over!') : '');
    r.style.color = rem === 0 ? 'var(--honest)' : 'var(--verm)';
    (m.querySelector('[data-ok]') as HTMLButtonElement).disabled = rem !== 0;
    return rem;
  };
  m.querySelectorAll('input').forEach((inp) =>
    inp.addEventListener('input', () => {
      b[(inp as HTMLInputElement).dataset.k as keyof Budget] = +(inp as HTMLInputElement).value;
      refresh();
    }),
  );
  refresh();
  await new Promise<void>((resolve) => {
    (m.querySelector('[data-auto]') as HTMLElement).onclick = () => {
      const rem = refresh();
      b.relief = Math.max(0, b.relief + rem);
      if (b.relief + rem < 0) b.pocket = Math.max(0, b.pocket + rem + b.relief);
      (m.querySelector('[data-k="relief"]') as HTMLInputElement).value = String(b.relief);
      if (refresh() !== 0) {
        // still over: trim the pocket fund first, then relief
        let over = -refresh();
        const take = Math.min(b.pocket, over);
        b.pocket -= take;
        over -= take;
        b.relief = Math.max(0, b.relief - over);
        refresh();
      }
    };
    (m.querySelector('[data-ok]') as HTMLElement).onclick = () => resolve();
  });
  wrap.remove();
  h.setControls(true);
  h.audio.sfx('success');
  if (b.pocket > 0) h.ui.toast(L(`"বিশেষ তহবিলে" ${taka(b.pocket)}… মানুষ লক্ষ্য করছে।`, `${taka(b.pocket)} in the "special fund"… people are noticing.`));
  return { ok: true, budget: b };
}

// ───────────────────────── Ballot guard ─────────────────────────
export async function ballotGuard(h: Host, hard: boolean): Promise<MinigameResult> {
  const boxPos = new THREE.Vector3(LOC.ballotRoom[0], groundAt(LOC.ballotRoom[0], LOC.ballotRoom[1]), LOC.ballotRoom[1]);
  const box = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.6), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.3, transparent: true, opacity: 0.9 }));
  body.position.y = 1.0;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.65), new THREE.MeshStandardMaterial({ color: 0x1e6b45 }));
  lid.position.y = 1.44;
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 1), new THREE.MeshStandardMaterial({ color: 0x6b4a2a }));
  table.position.y = 0.3;
  box.add(table, body, lid);
  box.position.copy(boxPos);
  box.traverse((m) => ((m as THREE.Mesh).castShadow = true));
  h.scene.add(box);
  let capture = 0;
  const dur = hard ? 75 : 60;
  const top = h.ui.overlay('panel mg mg-top', `<div class="title2">${L('ব্যালট বাক্স দখলের চেষ্টা', 'Ballot box under threat')}</div><div class="meterbar" style="margin-top:6px"><i style="width:0%;background:var(--verm)"></i></div><div style="font-size:13px;margin-top:4px">${L('দখলবাজদের ঘুষি / ধাক্কা দাও। পড়ে গেলে E চেপে গ্রেপ্তার করো।', 'Punch / push the grabbers. When one is down, press E to arrest.')}</div>`);
  const bar = top.querySelector('i') as HTMLElement;
  const goons: Actor[] = [];
  let t = 0;
  let spawnT = 1;
  let arrested = 0;
  h.audio.setMusic('tension');
  for (;;) {
    const dt = await h.frame();
    t += dt;
    h.ui.timer(dur - t);
    spawnT -= dt;
    const alive = goons.filter((g) => g.alive).length;
    if (spawnT < 0 && alive < (hard ? 5 : 3)) {
      spawnT = hard ? 3.2 : 4.5;
      const g = h.pop.add({ ...PRESETS.goon, top: 0x222222 }, 'goon');
      // grabbers come across the school field (in front of the building)
      const a = Math.random() * Math.PI;
      g.place(boxPos.x + Math.cos(a) * 22, boxPos.z + 6 + Math.sin(a) * 16);
      g.team = 'kalu';
      g.ai = 'goto';
      g.goal = new THREE.Vector2(boxPos.x, boxPos.z);
      g.maxHp = g.hp = 40;
      g.runSpeed = 4.2;
      goons.push(g);
      h.pop.fighters.push(g);
    }
    for (const g of goons) {
      if (!g.alive) continue;
      const d = Math.hypot(g.x - boxPos.x, g.z - boxPos.z);
      if (d < 2.2) {
        capture += dt * 9;
        g.anim.pose = 'push';
        g.goal = null;
        g.ai = 'idle';
        if (Math.random() < dt * 3) h.fx.emit('paper', boxPos.x, boxPos.y + 1.5, boxPos.z, 3);
      } else if (g.ai === 'idle' || g.ai === 'goto') {
        g.ai = 'goto';
        g.goal = new THREE.Vector2(boxPos.x, boxPos.z);
      }
    }
    // arrests
    const me = h.player();
    const downed = goons.find((g) => !g.alive && g.root.visible && me.distTo(g) < 2.2);
    h.ui.prompt(downed ? 'arrest' : null);
    if (downed && h.input.consume('interact')) {
      downed.root.visible = false;
      downed.x = 9999;
      arrested++;
      h.audio.sfx('whistle');
      h.ui.toast(L(`গ্রেপ্তার: ${num(arrested)}`, `Arrested: ${arrested}`), 1.5);
    }
    bar.style.width = `${Math.min(100, capture)}%`;
    if (capture >= 100) {
      h.audio.sfx('fail');
      h.ui.toast(L('ব্যালট বাক্স দখল হয়ে গেছে! আবার পাহারা দাও।', 'The box was captured! Guard it again.'), 3);
      capture = 0;
      t = 0;
      for (const g of goons) {
        g.root.visible = false;
        g.x = 9999;
        g.state = 'down';
      }
      await wait(h, 1.5);
    }
    if (t >= dur) break;
  }
  h.ui.prompt(null);
  h.ui.timer(null);
  h.audio.setMusic(null);
  for (const g of goons) h.pop.remove(g);
  h.pop.fighters = h.pop.fighters.filter((f) => !goons.includes(f));
  top.remove();
  h.scene.remove(box);
  h.audio.sfx('success');
  h.state.flags.ocArrests = true;
  return { ok: true, score: arrested };
}

// ───────────────────────── Voter queue ─────────────────────────
export async function voterLine(h: Host): Promise<MinigameResult> {
  const queueEnd = (): V2 => [LOC.kendroLine[0] + 1, LOC.kendroLine[1] + 2 + h.pop.crowd.length * 1.1 + delivered * 1.1];
  let delivered = 0;
  const elders: Actor[] = [];
  const spots: V2[] = [[-60, -50], [-98, -58], [-84, -40], [-56, -74]];
  spots.forEach((p, i) => {
    const e = h.pop.add({ ...(i % 2 ? PRESETS.nani : PRESETS.teacher), height: 0.94 }, 'elder');
    e.place(p[0], p[1]);
    e.walkSpeed = 1.3;
    e.ai = 'idle';
    elders.push(e);
  });
  const top = h.ui.overlay('panel mg mg-top', `<div class="title2">${L('ভোটের লাইন', 'The voting queue')}</div><div class="st" style="font-size:14px"></div>`);
  const st = top.querySelector('.st') as HTMLElement;
  const cutters: Actor[] = [];
  let cutT = 8;
  let cutsDone = 0;
  let escort: Actor | null = null;
  for (;;) {
    const dt = await h.frame();
    const me = h.player();
    cutT -= dt;
    if (cutT < 0 && cutsDone < 3) {
      cutT = 14;
      cutsDone++;
      const c = h.pop.add({ ...PRESETS.bolta, top: [0xe74c3c, 0x8e44ad, 0x16a085][cutsDone - 1] }, 'cutter');
      c.place(LOC.kendroLine[0] - 12, LOC.kendroLine[1] - 4);
      c.ai = 'goto';
      c.goal = new THREE.Vector2(LOC.kendroLine[0] + 0.2, LOC.kendroLine[1] + 1.2);
      c.team = 'kalu';
      c.hp = c.maxHp = 1;
      cutters.push(c);
      h.ui.toast(L('কেউ লাইন ভেঙে সামনে ঢুকছে! ধাক্কা দিয়ে সরাও (K)', 'Someone is cutting the line! Push them out (K)'));
    }
    for (const c of cutters) {
      if (c.state === 'down' || c.state === 'hit') {
        c.revive(1);
        c.ai = 'flee';
        c.team = 'neutral';
        h.audio.voice('r_bachao', { interrupt: false });
      }
    }
    // escort logic
    const near = elders.find((e) => e.ai === 'idle' && me.distTo(e) < 2.6);
    h.ui.prompt(near && !escort ? 'escort' : null);
    if (near && !escort && h.input.consume('interact')) {
      escort = near;
      near.ai = 'follow';
      near.target = me;
      h.audio.voice('r_hello', { interrupt: false });
    }
    if (escort) {
      const qe = queueEnd();
      // followers stop 3-7 m behind the leader (by actor id), so standing at the queue end with the
      // elder close behind also counts; otherwise some elders could never reach the 4 m radius
      const atLine = Math.hypot(me.x - qe[0], me.z - qe[1]) < 3 && me.distTo(escort) < 8.5;
      if (Math.hypot(escort.x - qe[0], escort.z - qe[1]) < 4 || atLine) {
        escort.ai = 'queue';
        escort.goal = new THREE.Vector2(qe[0], qe[1]);
        escort = null;
        delivered++;
        h.audio.sfx('coin');
      }
    }
    const activeCutters = cutters.filter((c) => c.ai !== 'flee').length;
    st.textContent = L(`বয়স্ক ভোটার: ${num(delivered)}/৪ · লাইন ভাঙা: ${num(activeCutters)}`, `Elderly voters: ${delivered}/4 · line-cutters: ${activeCutters}`);
    h.state.flags.queueMarker = true;
    h.markers(escort ? [queueEnd()] : elders.filter((e) => e.ai === 'idle').map((e) => [e.x, e.z] as V2).concat(cutters.filter((c) => c.ai !== 'flee').map((c) => [c.x, c.z] as V2)));
    if (delivered >= 4 && cutsDone >= 3 && activeCutters === 0) break;
  }
  h.ui.prompt(null);
  top.remove();
  for (const c of cutters) h.pop.remove(c);
  for (const e of elders) h.pop.remove(e);
  h.audio.sfx('success');
  return { ok: true };
}

// ───────────────────────── Stealth ─────────────────────────
export async function stealth(h: Host): Promise<MinigameResult> {
  const files: V2[] = [[-56, -37.5], [-28, -37.5], [-42, -40]];
  const meshes = files.map((f) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 0.45), new THREE.MeshStandardMaterial({ color: 0xd8b36a, emissive: 0x332200 }));
    m.position.set(f[0], groundAt(f[0], f[1]) + 0.9, f[1]);
    h.scene.add(m);
    return m;
  });
  const guard = h.pop.add(PRESETS.dudok, 'dudok');
  const path: V2[] = [[-48, -20], [-36, -20], [-26, -30], [-26, -39], [-58, -39], [-58, -24]];
  guard.place(path[0][0], path[0][1]);
  guard.walkSpeed = 1.5;
  guard.holdPose = null;
  guard.ai = 'scripted';
  const torch = new THREE.SpotLight(0xfff2b0, 40, 16, 0.5, 0.4, 1.2);
  torch.castShadow = false;
  h.scene.add(torch, torch.target);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(4.5, 11, 18, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }));
  h.scene.add(cone);
  const top = h.ui.overlay('panel mg mg-top', `<div class="title2">${L('রাতের অভিযান', 'Night job')}</div><div class="meterbar" style="margin-top:6px"><i style="width:0%;background:var(--verm)"></i></div><div class="st" style="font-size:13px;margin-top:4px"></div>`);
  const bar = top.querySelector('i') as HTMLElement;
  const st = top.querySelector('.st') as HTMLElement;
  let wp = 1;
  let detect = 0;
  let got = 0;
  let caught = false;
  let pauseT = 0;
  for (;;) {
    const dt = await h.frame();
    const me = h.player();
    const tgt = path[wp];
    const d = Math.hypot(tgt[0] - guard.x, tgt[1] - guard.z);
    if (pauseT > 0) {
      pauseT -= dt;
      guard.yaw += Math.sin(pauseT * 2) * dt;
      guard.step(dt, 0, 0, false, h.world.col);
    } else if (d < 1) {
      wp = (wp + 1) % path.length;
      pauseT = 2;
    } else guard.step(dt, (tgt[0] - guard.x) / d, (tgt[1] - guard.z) / d, false, h.world.col);
    guard.setProp('torch');
    const fx = Math.sin(guard.yaw);
    const fz = Math.cos(guard.yaw);
    torch.position.set(guard.x + fx * 0.4, guard.y + 1.2, guard.z + fz * 0.4);
    torch.target.position.set(guard.x + fx * 8, guard.y, guard.z + fz * 8);
    cone.position.set(guard.x + fx * 5.5, guard.y + 0.9, guard.z + fz * 5.5);
    cone.rotation.set(Math.PI / 2, 0, 0);
    cone.rotation.order = 'YXZ';
    cone.rotation.y = guard.yaw;
    cone.rotation.x = -Math.PI / 2;
    // detection
    const dx = me.x - guard.x;
    const dz = me.z - guard.z;
    const dist = Math.hypot(dx, dz);
    const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / (dist || 1))));
    const crouch = me.anim.pose === 'crouch';
    if (dist < 11 && ang < 0.55) detect += dt * (crouch ? 28 : 60) * (1.2 - dist / 11);
    else if (dist < 2.2) detect += dt * 40;
    else detect = Math.max(0, detect - dt * 15);
    bar.style.width = `${Math.min(100, detect)}%`;
    const fi = files.findIndex((f, i) => meshes[i].visible && Math.hypot(me.x - f[0], me.z - f[1]) < 2);
    h.ui.prompt(fi >= 0 ? 'file' : null);
    if (fi >= 0 && h.input.consume('interact')) {
      meshes[fi].visible = false;
      got++;
      h.audio.sfx('poster');
    }
    st.textContent = L(`ফাইল: ${num(got)}/৩ · C চেপে নিচু হয়ে চলো, টর্চের আলো এড়াও`, `Files: ${got}/3 · hold C to crouch, avoid the torchlight`);
    h.markers(files.filter((_, i) => meshes[i].visible));
    if (detect >= 100) {
      caught = true;
      break;
    }
    if (got >= 3) break;
  }
  h.ui.prompt(null);
  top.remove();
  h.scene.remove(torch, torch.target, cone);
  meshes.forEach((m) => h.scene.remove(m));
  if (caught) {
    guard.faceTo(h.player());
    await h.ui.line('dudok', L('এই যে চেয়ারম্যান সাহেব! রাত বারোটায় ফাইল নিয়া কই যান?', 'Well, Chairman Saheb! Where are you going with files at midnight?'), 3500);
    h.ui.endDialogue();
    h.audio.sfx('fail');
  } else h.audio.sfx('success');
  h.pop.remove(guard);
  return { ok: true, caught };
}

// ───────────────────────── Vote count ─────────────────────────
export async function showCount(h: Host, v: { rahim: number; kalu: number; byWard: number[] }, recount: boolean): Promise<void> {
  h.setControls(false);
  const rows = v.byWard
    .map((r, i) => {
      const cast = Math.round(WARD_VOTERS[i] * (0.62 + (h.state.flags.lineHelped ? 0.08 : 0) + (i % 3) * 0.02));
      return `<tr data-r="${i}" style="opacity:0.15"><td>${L('ওয়ার্ড', 'Ward')} ${num(i + 1)} <small class="dim">${L(VILLAGES[i].bn, VILLAGES[i].en)}</small></td><td>${num(r)}</td><td>${num(cast - r)}</td></tr>`;
    })
    .join('');
  const wrap = h.ui.overlay('modal-wrap', `<div class="panel modal"><h2>${recount ? L('পুনর্গণনা', 'Recount') : L('ভোট গণনা', 'Counting the votes')}</h2><p class="meta">${L('নিজামপুর ইউনিয়ন পরিষদ · চেয়ারম্যান পদ', 'Nijampur Union Parishad · Chairman')}</p>
  <table class="result-table"><tr><th></th><th>${icon('cup', 16)} ${L('রহিম', 'Rahim')}</th><th>${icon('umbrella', 16)} ${L('কালু', 'Kalu')}</th></tr>${rows}
  <tr class="tot" style="opacity:0"><th>${L('মোট', 'Total')}</th><th class="big-num">${num(v.rahim)}</th><th class="big-num">${num(v.kalu)}</th></tr></table><p class="res" style="opacity:0"></p><div class="row"><button class="btn primary" hidden>${L('চালিয়ে যাও', 'Continue')}</button></div></div>`);
  for (let i = 0; i < 9; i++) {
    await wait(h, 0.45);
    (wrap.querySelector(`[data-r="${i}"]`) as HTMLElement).style.opacity = '1';
    h.audio.sfx('click');
  }
  await wait(h, 0.6);
  (wrap.querySelector('.tot') as HTMLElement).style.opacity = '1';
  const res = wrap.querySelector('.res') as HTMLElement;
  const won = v.rahim > v.kalu;
  res.style.opacity = '1';
  res.innerHTML = won
    ? `<b style="color:var(--mari)">${L(`রহিম ${num(v.rahim - v.kalu)} ভোটে জয়ী!`, `Rahim wins by ${v.rahim - v.kalu} votes!`)}</b> ${recount ? L('ভুয়া ব্যালট বাতিল হয়েছে।', 'Fake ballots were thrown out.') : ''}`
    : `<b style="color:var(--verm)">${L('কালু এগিয়ে! কিন্তু বাক্সে অনেক ভুয়া ব্যালটের গন্ধ… পুনর্গণনার আবেদন করা হলো।', 'Kalu leads! But the boxes smell of fake ballots… a recount has been requested.')}</b>`;
  if (won) {
    h.audio.sfx('cheer');
    h.fx.emit('confetti', h.player().x, h.player().y + 3, h.player().z, 120, 4);
  } else h.audio.sfx('fail');
  const btn = wrap.querySelector('button') as HTMLButtonElement;
  btn.hidden = false;
  btn.focus();
  await new Promise<void>((r) => {
    btn.onclick = () => r();
    const iv = setInterval(() => {
      if (h.input.consume('interact') || h.input.consume('skip')) {
        clearInterval(iv);
        r();
      }
    }, 50);
  });
  wrap.remove();
  h.setControls(true);
}

// ───────────────────────── Side missions ─────────────────────────
export type SideId = 'tea' | 'race' | 'fish' | 'football';
export const SIDE_SPOTS: Record<SideId, V2> = {
  tea: [LOC.chaDokan[0] + 5, LOC.chaDokan[1] - 1],
  race: [LOC.rickshawStand[0] - 4, LOC.rickshawStand[1] + 2],
  fish: [LOC.pond[0] + 16, LOC.pond[1] + 6],
  football: [LOC.field[0], LOC.field[1] + 18],
};
export const SIDE_NAMES: Record<SideId, [string, string]> = {
  tea: ['চায়ের দোকানে চা বানাও', 'Brew tea at the stall'],
  race: ['রিকশা রেস', 'Rickshaw race'],
  fish: ['পুকুরে মাছ ধরা', 'Fishing at the pond'],
  football: ['স্কুল মাঠে ফুটবল', 'Football at the school field'],
};

const TEAS = [
  { id: 'milk', bn: 'দুধ চা', en: 'Milk tea', v: 'tea_milk' },
  { id: 'red', bn: 'রং চা (আদা)', en: 'Red tea (ginger)', v: 'tea_red' },
  { id: 'lemon', bn: 'লেবু চা', en: 'Lemon tea', v: 'tea_lemon' },
  { id: 'malai', bn: 'মালাই চা', en: 'Malai tea', v: 'tea_malai' },
];

export async function teaShift(h: Host): Promise<boolean> {
  const lvl = h.state.side.tea;
  const n = 4 + lvl;
  const limit = Math.max(3, 8 - lvl * 0.45);
  h.setControls(false);
  const panel = h.ui.overlay('panel mg mg-bottom', '');
  let right = 0;
  for (let i = 0; i < n; i++) {
    const order = TEAS[Math.floor(Math.random() * TEAS.length)];
    void h.audio.voice(order.v);
    let pick = -1;
    panel.innerHTML = `<div class="title2">${L(`শিফট ${num(lvl + 1)} · কাস্টমার ${num(i + 1)}/${num(n)}`, `Shift ${lvl + 1} · customer ${i + 1}/${n}`)}</div><div style="font-size:17px;margin-top:4px">🗨 ${getLang() === 'bn' ? order.bn : order.en}?</div><div class="meterbar" style="margin-top:8px"><i style="width:100%"></i></div><div class="opt-grid">${TEAS.map((t, k) => `<button class="btn" data-k="${k}"><span class="key">${k + 1}</span> ${getLang() === 'bn' ? t.bn : t.en}</button>`).join('')}</div>`;
    panel.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => (pick = +(b as HTMLElement).dataset.k!)));
    const bar = panel.querySelector('.meterbar i') as HTMLElement;
    let t = 0;
    while (pick < 0 && t < limit) {
      t += await h.frame();
      bar.style.width = `${100 - (t / limit) * 100}%`;
      for (let k = 0; k < 3; k++) if (h.input.consume(`choice${k + 1}` as 'choice1')) pick = k;
      if (h.input.consume('interact')) pick = 3;
      h.cam.cine(new THREE.Vector3(LOC.chaDokan[0] + 8, 3, LOC.chaDokan[1] + 6), new THREE.Vector3(LOC.chaDokan[0] + 4, 1.4, LOC.chaDokan[1] - 3));
    }
    if (pick >= 0 && TEAS[pick].id === order.id) {
      right++;
      h.audio.sfx('coin');
      h.fx.emit('smoke', LOC.chaDokan[0] + 5.4, 1.8, LOC.chaDokan[1] - 4.8, 6);
    } else h.audio.sfx('fail', 0.4);
  }
  panel.remove();
  h.cam.release();
  h.setControls(true);
  return right / n >= 0.75;
}

export async function fishing(h: Host): Promise<boolean> {
  const lvl = h.state.side.fish;
  const target = 3 + Math.floor(lvl / 2);
  const me = h.player();
  h.teleport(SIDE_SPOTS.fish);
  me.faceTo({ x: LOC.pond[0], z: LOC.pond[1] });
  h.setControls(false);
  me.holdPose = 'fish';
  const bob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0x551100 }));
  const bobPos = new THREE.Vector3(me.x + Math.sin(me.yaw) * 6, -0.55, me.z + Math.cos(me.yaw) * 6);
  bob.position.copy(bobPos);
  bob.visible = false;
  h.scene.add(bob);
  const panel = h.ui.overlay('panel mg mg-bottom', '');
  const fishNames = [['পুঁটি', 'Puti'], ['তেলাপিয়া', 'Tilapia'], ['শিং', 'Shing'], ['রুই', 'Rohu'], ['কাতলা', 'Catla'], ['বোয়াল', 'Boal']];
  let caught = 0;
  let tries = 0;
  while (caught < target && tries < target + 4) {
    tries++;
    panel.innerHTML = `<div class="title2">${L(`মাছ: ${num(caught)}/${num(target)}`, `Fish: ${caught}/${target}`)}</div><div>${L('E চেপে ছিপ ফেলো', 'Press E to cast')}</div>`;
    while (!h.input.consume('interact') && !h.input.consume('punch')) {
      await h.frame();
      h.cam.cine(new THREE.Vector3(me.x - Math.sin(me.yaw) * 4 + 2, me.y + 2.4, me.z - Math.cos(me.yaw) * 4), bobPos);
    }
    h.audio.sfx('cast');
    bob.visible = true;
    panel.innerHTML = `<div class="title2">${L('ফাতনার দিকে চোখ রাখো… ডুবলেই E!', 'Watch the float… press E when it dips!')}</div>`;
    const waitT = 1.5 + Math.random() * 4;
    let t = 0;
    let early = false;
    while (t < waitT) {
      t += await h.frame();
      bob.position.y = bobPos.y + Math.sin(t * 3) * 0.02;
      if (h.input.consume('interact')) {
        early = true;
        break;
      }
    }
    if (early) {
      h.ui.toast(L('তাড়াহুড়া! মাছ পালালো।', 'Too early! The fish fled.'), 1.5);
      bob.visible = false;
      continue;
    }
    h.audio.sfx('bite');
    const windowT = Math.max(0.45, 1.0 - lvl * 0.05);
    let bit = false;
    t = 0;
    while (t < windowT) {
      t += await h.frame();
      bob.position.y = bobPos.y - 0.12;
      if (h.input.consume('interact') || h.input.consume('punch')) {
        bit = true;
        break;
      }
    }
    if (!bit) {
      h.ui.toast(L('দেরি হয়ে গেলো!', 'Too slow!'), 1.5);
      bob.visible = false;
      continue;
    }
    // reel: keep the cursor inside the green zone by holding E/Space
    panel.innerHTML = `<div class="title2">${L('টানো! E / Space চেপে ধরে সবুজে রাখো', 'Reel! Hold E / Space to keep it in the green')}</div><div class="meterbar" style="height:22px;margin-top:8px"><div class="zone" style="left:35%;width:30%"></div><div class="cursor"></div></div><div class="meterbar" style="margin-top:6px"><i style="width:0%"></i></div>`;
    const cur = panel.querySelector('.cursor') as HTMLElement;
    const prog = panel.querySelectorAll('.meterbar')[1].querySelector('i') as HTMLElement;
    let pos = 0.5;
    let vel = 0;
    let p = 0;
    let holding = false;
    const hold = (v: boolean) => () => (holding = v);
    panel.addEventListener('pointerdown', hold(true));
    panel.addEventListener('pointerup', hold(false));
    t = 0;
    while (p < 1 && t < 9) {
      const dt = await h.frame();
      t += dt;
      const held = holding || h.input.down('KeyE') || h.input.down('Space');
      vel += (held ? 1.6 : -1.6) * dt + Math.sin(t * (2 + lvl * 0.3)) * dt * (1 + lvl * 0.2);
      vel *= 0.96;
      pos = Math.max(0, Math.min(1, pos + vel * dt));
      if (pos > 0.35 && pos < 0.65) p += dt / 2.6;
      else p = Math.max(0, p - dt / 6);
      cur.style.left = `${pos * 100}%`;
      prog.style.width = `${p * 100}%`;
      bob.position.x = bobPos.x + Math.sin(t * 7) * 0.2;
    }
    bob.visible = false;
    if (p >= 1) {
      caught++;
      const f = fishNames[Math.min(fishNames.length - 1, Math.floor(Math.random() * (2 + lvl)))];
      h.audio.voice('fish_catch');
      h.fx.emit('splash', bobPos.x, -0.5, bobPos.z, 20);
      h.ui.toast(L(`${f[0]} মাছ ধরা পড়েছে!`, `Caught a ${f[1]}!`), 2);
    } else h.ui.toast(L('মাছ ছুটে গেলো!', 'It got away!'), 1.5);
  }
  panel.remove();
  h.scene.remove(bob);
  me.holdPose = null;
  h.cam.release();
  h.setControls(true);
  return caught >= target;
}

const RACE_TRACKS: V2[][] = [
  [[16, -16], [0, -70], [-42, -14], [4, 0], [16, -16]],
  [[16, -16], [4, 0], [2, 60], [-22, 40], [-52, 70], [2, 52], [4, 0], [16, -16]],
  [[16, -16], [-42, -14], [-160, -20], [-120, 10], [-42, -14], [4, 0], [16, -16]],
];

export async function rickshawRace(h: Host): Promise<boolean> {
  const lvl = h.state.side.race;
  const track = RACE_TRACKS[lvl % RACE_TRACKS.length];
  const start = track[0];
  const mine = h.pop.park('rickshaw', start[0], start[1], Math.atan2(track[1][0] - start[0], track[1][1] - start[1]));
  h.mountPlayer(mine);
  const rivals: Vehicle[] = [];
  for (let i = 0; i < 3; i++) {
    const v = h.pop.park('rickshaw', start[0] + (i + 1) * 1.8, start[1] + 1.5, mine.yaw);
    const d = h.pop.add(PRESETS.krishok, 'racer');
    d.state = 'vehicle';
    d.vehicle = v;
    v.driver = d;
    v.ai = { route: track, idx: 1, dir: 1 };
    rivals.push(v);
  }
  void h.audio.voice('race_go');
  await wait(h, 1.2);
  h.audio.sfx('bell');
  const laps = track.length - 1;
  let cp = 1;
  h.checkpoint(track[cp]);
  const rivalIdx = rivals.map(() => 1);
  let t = 0;
  let win = false;
  const top = h.ui.overlay('panel mg mg-top', `<div class="title2">${L('রিকশা রেস', 'Rickshaw race')}</div><div class="st"></div>`);
  const st = top.querySelector('.st') as HTMLElement;
  for (;;) {
    const dt = await h.frame();
    t += dt;
    const me = h.player();
    if (Math.hypot(me.x - track[cp][0], me.z - track[cp][1]) < 8) {
      cp++;
      h.audio.sfx('click');
      if (cp > laps) {
        win = true;
        break;
      }
      h.checkpoint(track[cp]);
    }
    let lost = false;
    rivals.forEach((v, i) => {
      const tg = track[rivalIdx[i]];
      const dx = tg[0] - v.x;
      const dz = tg[1] - v.z;
      const d = Math.hypot(dx, dz);
      if (d < 6) {
        rivalIdx[i]++;
        if (rivalIdx[i] > laps) lost = true;
        return;
      }
      v.yaw = Math.atan2(dx, dz);
      v.speed = Math.min(v.speed + dt * 3, (5.2 + lvl * 0.25 + i * 0.25) * (1 - h.pop.mudAt(v.x, v.z) * 0.4));
      v.x += Math.sin(v.yaw) * v.speed * dt;
      v.z += Math.cos(v.yaw) * v.speed * dt;
      v.updateVisual(dt, t, groundAt(v.x, v.z));
    });
    const place = 1 + rivalIdx.filter((r) => r > cp).length;
    st.textContent = L(`চেকপয়েন্ট ${num(cp - 1)}/${num(laps)} · অবস্থান ${num(place)}`, `Checkpoint ${cp - 1}/${laps} · position ${place}`);
    h.markers([track[Math.min(cp, laps)]]);
    if (lost) break;
    if (t > 240) break;
  }
  top.remove();
  h.checkpoint(null);
  h.dismount();
  for (const v of rivals) {
    h.pop.remove(v.driver as Actor);
    h.scene.remove(v.root);
    h.pop.parked = h.pop.parked.filter((p) => p !== v);
  }
  h.scene.remove(mine.root);
  h.pop.parked = h.pop.parked.filter((p) => p !== mine);
  if (win) h.fx.emit('confetti', h.player().x, h.player().y + 2, h.player().z, 60, 3);
  return win;
}

export async function football(h: Host): Promise<boolean> {
  const lvl = h.state.side.football;
  const [fx, fz] = LOC.field;
  const fy = groundAt(fx, fz);
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, flatShading: true }));
  ball.castShadow = true;
  h.scene.add(ball);
  const bp = new THREE.Vector3(fx, fy + 0.22, fz);
  const bv = new THREE.Vector3();
  const mates: Actor[] = [];
  const foes: Actor[] = [];
  for (let i = 0; i < 2; i++) {
    const a = h.pop.add({ ...PRESETS.boy, top: 0xf1c40f }, 'mate');
    a.place(fx - 8, fz - 6 + i * 12);
    a.ai = 'scripted';
    mates.push(a);
  }
  for (let i = 0; i < 3; i++) {
    const a = h.pop.add({ ...PRESETS.boy, top: 0x2e86c1 }, 'foe');
    a.place(fx + 8, fz - 8 + i * 8);
    a.runSpeed = 4.2 + lvl * 0.2;
    a.ai = 'scripted';
    foes.push(a);
  }
  h.teleport([fx - 4, fz]);
  let us = 0;
  let them = 0;
  let t = 0;
  const top = h.ui.overlay('panel mg mg-top', `<div class="title2">${L('ফুটবল · ৩ গোলে জয়', 'Football · first to 3')}</div><div class="big-num sc" style="font-size:24px"></div><div style="font-size:12px">${L('বলের কাছে গিয়ে J / ঘুষি বোতামে কিক', 'Get to the ball and kick with J / punch')}</div>`);
  const sc = top.querySelector('.sc') as HTMLElement;
  const reset = () => {
    bp.set(fx, fy + 0.22, fz);
    bv.set(0, 0, 0);
  };
  const kick = (a: Actor, tx: number, power: number) => {
    const dx = tx - a.x;
    const dz = (fz + (Math.random() - 0.5) * 4) - a.z;
    const l = Math.hypot(dx, dz) || 1;
    bv.set((dx / l) * power, 2, (dz / l) * power);
    h.audio.sfx('kick');
    a.anim.pose = 'kick';
    a.anim.t = 0;
  };
  while (us < 3 && them < 3 && t < 180) {
    const dt = await h.frame();
    t += dt;
    const me = h.player();
    // ball physics
    bv.y -= 14 * dt;
    bp.addScaledVector(bv, dt);
    if (bp.y < fy + 0.22) {
      bp.y = fy + 0.22;
      bv.y = Math.abs(bv.y) * 0.4;
      bv.x *= 0.985;
      bv.z *= 0.985;
    }
    bv.x *= 1 - dt * 0.6;
    bv.z *= 1 - dt * 0.6;
    if (Math.abs(bp.z - fz) > 16.5) {
      bv.z *= -0.6;
      bp.z = fz + Math.sign(bp.z - fz) * 16.5;
    }
    if (Math.abs(bp.x - fx) > 28) {
      if (Math.abs(bp.z - fz) < 3 && bp.y < fy + 2.3) {
        if (bp.x > fx) us++;
        else them++;
        h.audio.sfx('goal');
        void h.audio.voice('goal');
        h.fx.emit('confetti', bp.x, bp.y + 1, bp.z, 50, 3);
        reset();
        continue;
      }
      bv.x *= -0.6;
      bp.x = fx + Math.sign(bp.x - fx) * 28;
    }
    ball.position.copy(bp);
    ball.rotation.x += bv.z * dt * 3;
    ball.rotation.z -= bv.x * dt * 3;
    // player kick
    if (me.distTo({ x: bp.x, z: bp.z }) < 1.4) {
      h.ui.prompt('kick', 'J');
      if (h.input.peek('punch')) {
        h.input.consume('punch');
        kick(me, fx + 30, 13);
      }
    } else h.ui.prompt(null);
    // AI
    const ai = (a: Actor, goalX: number, speed: number) => {
      const d = a.distTo({ x: bp.x, z: bp.z });
      const dx = (bp.x - a.x) / (d || 1);
      const dz = (bp.z - a.z) / (d || 1);
      a.step(dt, dx, dz, d > 3, h.world.col);
      a.speed = Math.min(a.speed, speed);
      if (d < 1.1 && Math.random() < dt * 3) kick(a, goalX, 9 + lvl * 0.5);
    };
    foes.forEach((f, i) => ai(f, fx - 30, 3.6 + lvl * 0.3 + i * 0.1));
    mates.forEach((m) => ai(m, fx + 30, 3.4));
    sc.textContent = `${num(us)} – ${num(them)}  ·  ${num(Math.ceil(180 - t))}s`;
  }
  h.ui.prompt(null);
  top.remove();
  h.scene.remove(ball);
  for (const a of [...mates, ...foes]) h.pop.remove(a);
  return us > them;
}
