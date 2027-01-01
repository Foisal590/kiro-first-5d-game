// DOM HUD, dialogue, modals and touch controls. Reads game state; dispatches intents through callbacks.
import { getLang, num, taka, tr, type L10n } from '../core/i18n';
import type { GameState, Season } from '../game/state';
import type { Input, Action } from '../core/input';
import { icon } from './icons';
import { rotateHint } from './pwa';
import { LOC, ROADS, VILLAGES, WARD_HUBS, riverX, RIVER_HALF_WIDTH, type V2 } from '../data/map';

export const NAMES: Record<string, L10n> = {
  rahim: { bn: 'রহিম', en: 'Rahim' },
  sumon: { bn: 'সুমন', en: 'Sumon' },
  mitu: { bn: 'মিতু', en: 'Mitu' },
  kalu: { bn: 'কালু ভাই', en: 'Kalu Bhai' },
  oc: { bn: 'ওসি সাহেব', en: 'OC Saheb' },
  murobbi: { bn: 'মুরুব্বি চাচা', en: 'Murobbi Chacha' },
  nani: { bn: 'জমিলা নানি', en: 'Jamila Nani' },
  krishok: { bn: 'করিম চাচা (কৃষক)', en: 'Karim Chacha (farmer)' },
  jele: { bn: 'নিতাই দাদা (জেলে)', en: 'Nitai Dada (fisherman)' },
  contractor: { bn: 'ঠিকাদার মজনু', en: 'Contractor Mojnu' },
  dudok: { bn: 'দুদক কর্মকর্তা', en: 'ACC officer' },
  bolta: { bn: 'বল্টু', en: 'Boltu' },
  hashem: { bn: 'হাশেম মামা', en: 'Hashem Mama' },
  villager: { bn: 'গ্রামবাসী', en: 'Villager' },
  presiding: { bn: 'প্রিসাইডিং অফিসার', en: 'Presiding officer' },
  narrator: { bn: 'বর্ণনা', en: 'Narrator' },
  teacher: { bn: 'মাস্টার সাহেব', en: 'Schoolteacher' },
  kerani: { bn: 'কেরানি সাহেব', en: 'Clerk' },
  boy: { bn: 'পল্টু (ছোট)', en: 'Little Poltu' },
  woman: { bn: 'গ্রামের বোন', en: 'Village woman' },
  elder: { bn: 'গ্রামের মুরুব্বি', en: 'Village elder' },
};

export const ROLES: Record<string, L10n> = {
  rahim: { bn: 'প্রার্থী · ভাষণ', en: 'Candidate · speeches' },
  sumon: { bn: 'যোদ্ধা · লাঠি', en: 'Fighter · lathi' },
  mitu: { bn: 'ফেসবুক লাইভ', en: 'Facebook live' },
  kalu: { bn: 'প্রতিদ্বন্দ্বী', en: 'Rival' },
  oc: { bn: 'পুলিশ · গ্রেপ্তার', en: 'Police · arrests' },
  murobbi: { bn: 'মুরুব্বি · সালিশ', en: 'Elder · mediation' },
};

const SEASONS: Record<Season, L10n> = {
  hemonto: { bn: 'হেমন্ত', en: 'Late autumn' },
  sheet: { bn: 'শীত', en: 'Winter' },
  boshonto: { bn: 'বসন্ত', en: 'Spring' },
  grishmo: { bn: 'গ্রীষ্ম', en: 'Summer' },
  borsha: { bn: 'বর্ষা', en: 'Monsoon' },
  shorat: { bn: 'শরৎ', en: 'Early autumn' },
};

const PROMPTS: Record<string, L10n> = {
  talk: { bn: 'কথা বলো', en: 'Talk' },
  start: { bn: 'শুরু করো', en: 'Start' },
  poster: { bn: 'পোস্টার ঝোলাও', en: 'Hang poster' },
  rumor: { bn: 'গুজব যাচাই করো', en: 'Fact-check' },
  file: { bn: 'ফাইল নাও', en: 'Take file' },
  receipt: { bn: 'রশিদ নাও', en: 'Take receipt' },
  relief: { bn: 'ত্রাণ দাও', en: 'Hand out relief' },
  nomination: { bn: 'মনোনয়ন জমা দাও', en: 'File nomination' },
  bed: { bn: 'ঘুমাও', en: 'Sleep' },
  inaugurate: { bn: 'উদ্বোধন করো', en: 'Inaugurate' },
  goat: { bn: 'ছাগল উদ্ধার', en: 'Rescue goat' },
  follow: { bn: 'মিছিলের কাছে থাকো!', en: 'Stay with the procession!' },
  vehicle: { bn: 'গাড়িতে ওঠো', en: 'Get in' },
  exit: { bn: 'নামো', en: 'Get out' },
  kissa: { bn: 'গ্রামের কিসসা পড়ো', en: 'Read village story' },
  side: { bn: 'সাইড মিশন', en: 'Side mission' },
  arrest: { bn: 'গ্রেপ্তার করো', en: 'Arrest' },
  escort: { bn: 'সাথে নাও', en: 'Escort' },
  dev: { bn: 'ডেভেলপারের বাসায় ঢোকো', en: 'Visit the developer' },
  kick: { bn: 'বলে লাথি', en: 'Kick ball' },
  visit: { bn: 'দেখা করো', en: 'Greet' },
  hug: { bn: 'কোলাকুলি করো', en: 'Embrace (kolakuli)' },
  handshake: { bn: 'হাত মেলাও', en: 'Shake hands' },
  chocolate: { bn: 'চকলেট দাও', en: 'Give chocolate' },
  salam: { bn: 'সালাম দাও', en: 'Say salaam' },
};

const ICONS = {
  astha: '<path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z" fill="currentColor"/>',
  sotota: '<path d="M12 3v18M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z" stroke="currentColor" stroke-width="2" fill="none"/>',
  taka: '<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="12" cy="12" r="4.5" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M12 8.5v7" stroke="currentColor" stroke-width="1.6"/>',
  bhoy: '<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="9" cy="10" r="1.4" fill="currentColor"/><circle cx="15" cy="10" r="1.4" fill="currentColor"/><ellipse cx="12" cy="15.5" rx="2.2" ry="2.6" fill="currentColor"/>',
};

function shortMoney(v: number): string {
  if (v >= 10_000_000) return `${num(Math.round(v / 1_000_000) / 10)}${getLang() === 'bn' ? 'কো' : 'cr'}`;
  if (v >= 100_000) return `${num(Math.round(v / 10_000) / 10)}${getLang() === 'bn' ? 'লা' : 'L'}`;
  if (v >= 1000) return `${num(Math.round(v / 1000))}${getLang() === 'bn' ? 'হা' : 'k'}`;
  return num(v);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

export interface MapMarker { x: number; z: number; color: string; size?: number }

export class UI {
  root: HTMLElement;
  private obj: HTMLElement;
  private meters: HTMLElement;
  private promptEl: HTMLElement;
  private toastEl: HTMLElement;
  private timerEl: HTMLElement;
  private mapCanvas: HTMLCanvasElement;
  private mapBg: HTMLCanvasElement;
  private dlg: HTMLElement;
  private fadeEl: HTMLElement;
  private redEl: HTMLElement;
  private hpEl: HTMLElement;
  private stuckEl: HTMLElement;
  private iconbar: HTMLElement;
  private staminaEl: HTMLElement;
  private placeEl: HTMLElement;
  private placeT = 0;
  private lastPlace = '';
  private lastStamina = -1;
  fpsEl: HTMLElement;
  portraits: Record<string, string> = {};
  touch: HTMLElement | null = null;
  private lastMeters = { astha: -1, sotota: -1, taka: -1, bhoy: -1 };
  private toastT = 0;
  hudVisible = true;
  onIcon: (id: 'pause' | 'meme' | 'switch' | 'map' | 'fullscreen') => void = () => {};
  private skipResolve: (() => void) | null = null;

  constructor(root: HTMLElement, private input: Input) {
    this.root = root;
    this.obj = el('div', 'panel objective');
    this.meters = el('div', 'panel meters');
    this.promptEl = el('div', 'panel prompt');
    this.toastEl = el('div', 'panel toast');
    this.timerEl = el('div', 'panel timer');
    this.hpEl = el('div', 'panel hpbar', '<div style="display:flex;justify-content:space-between"><span class="nm"></span><span class="v"></span></div><div class="meterbar" style="margin-top:4px"><i></i></div>');
    this.stuckEl = el('div', 'panel stuck', '<div class="t"></div><div class="bar"><i></i></div>');
    const mm = el('button', 'minimap');
    mm.setAttribute('aria-label', 'Open map (N)');
    mm.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onIcon('map');
    });
    this.mapCanvas = el('canvas');
    this.mapCanvas.width = this.mapCanvas.height = 256;
    mm.appendChild(this.mapCanvas);
    // stamina: an arc hugging the lower edge of the minimap, hidden while full
    this.staminaEl = el('div', 'stamina', '<svg viewBox="0 0 100 100" aria-hidden="true"><path class="trk" d="M 12.4 72 A 44 44 0 0 0 87.6 72"/><path class="fill" d="M 12.4 72 A 44 44 0 0 0 87.6 72" pathLength="100"/></svg>');
    this.staminaEl.setAttribute('role', 'meter');
    this.staminaEl.setAttribute('aria-label', 'Stamina');
    this.staminaEl.setAttribute('aria-valuemin', '0');
    this.staminaEl.setAttribute('aria-valuemax', '100');
    mm.appendChild(this.staminaEl);
    this.mapBg = this.drawMapBackground();
    this.dlg = el('div', 'panel dialogue');
    this.fadeEl = el('div', 'fade');
    this.redEl = el('div', 'flash-red');
    this.fpsEl = el('div', 'fps');
    this.iconbar = el('div', 'iconbar');
    const ib = (id: 'pause' | 'meme' | 'switch' | 'map' | 'fullscreen', svg: string, label: L10n) => {
      const b = el('button', 'ibtn', svg);
      b.setAttribute('aria-label', label.en);
      b.title = tr(label);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onIcon(id);
      });
      this.iconbar.appendChild(b);
    };
    ib('pause', '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" fill="currentColor"/><rect x="14" y="5" width="4" height="14" fill="currentColor"/></svg>', { bn: 'বিরতি', en: 'Pause' });
    ib('meme', '<svg viewBox="0 0 24 24"><path d="M3 10v4h4l5 4V6L7 10zM15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" stroke-width="2" fill="none"/></svg>', { bn: 'মিম সাউন্ড', en: 'Meme sounds' });
    ib('switch', '<svg viewBox="0 0 24 24"><path d="M4 8h13l-3-3M20 16H7l3 3" stroke="currentColor" stroke-width="2.2" fill="none"/></svg>', { bn: 'চরিত্র বদল', en: 'Switch character' });
    if (input.isTouch) ib('fullscreen', icon('fullscreen', 22), { bn: 'পূর্ণ পর্দা', en: 'Full screen' });
    rotateHint(root);
    this.placeEl = el('div', 'place', '<div class="v"></div><div class="w"></div>');
    this.placeEl.setAttribute('aria-live', 'polite');
    for (const e of [this.obj, this.meters, mm, this.placeEl, this.iconbar, this.promptEl, this.toastEl, this.timerEl, this.hpEl, this.stuckEl, this.dlg, this.redEl, this.fadeEl, this.fpsEl]) root.appendChild(e);
    this.promptEl.hidden = this.toastEl.hidden = this.timerEl.hidden = this.dlg.hidden = this.hpEl.hidden = this.stuckEl.hidden = true;
    this.buildMeters();
  }

  setHud(v: boolean): void {
    this.hudVisible = v;
    for (const e of [this.obj, this.meters, this.mapCanvas.parentElement!, this.iconbar]) e.hidden = !v;
    if (this.touch) this.touch.hidden = !v;
  }

  private buildMeters(): void {
    const ids: Array<['astha' | 'sotota' | 'taka' | 'bhoy', L10n, string]> = [
      ['astha', { bn: 'আস্থা', en: 'Trust' }, 'var(--trust)'],
      ['sotota', { bn: 'সততা', en: 'Honesty' }, 'var(--honest)'],
      ['taka', { bn: 'টাকা', en: 'Money' }, 'var(--money)'],
      ['bhoy', { bn: 'ভয়', en: 'Fear' }, 'var(--fear)'],
    ];
    this.meters.innerHTML = ids
      .map(
        ([id, l, c]) => `<div class="meter" data-m="${id}" style="color:${c}">
        <svg class="ring" viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" stroke="rgba(255,255,255,0.12)" stroke-width="4" fill="none"/>
        <circle class="arc" cx="22" cy="22" r="18" stroke="${c}" stroke-width="4" fill="none" stroke-linecap="round" stroke-dasharray="113" stroke-dashoffset="113" transform="rotate(-90 22 22)"/>
        <g transform="translate(10 10)">${ICONS[id]}</g></svg>
        <span class="val">0</span><span class="lbl">${tr(l)}</span></div>`,
      )
      .join('') + '<div class="row2"><span class="taka"></span><span class="heat"></span><span class="clock"></span></div>';
  }

  updateMeters(s: GameState): void {
    const m = s.meters;
    for (const k of ['astha', 'sotota', 'taka', 'bhoy'] as const) {
      const v = m[k];
      if (this.lastMeters[k] === v) continue;
      const node = this.meters.querySelector(`[data-m="${k}"]`) as HTMLElement;
      if (!node) continue;
      const frac = k === 'taka' ? Math.min(1, v / 1_000_000) : v / 100;
      (node.querySelector('.arc') as SVGCircleElement).setAttribute('stroke-dashoffset', String(113 * (1 - frac)));
      (node.querySelector('.val') as HTMLElement).textContent = k === 'taka' ? shortMoney(v) : num(v);
      if (this.lastMeters[k] >= 0) {
        node.classList.remove('bump');
        void node.offsetWidth;
        node.classList.add('bump');
      }
      this.lastMeters[k] = v;
    }
    (this.meters.querySelector('.taka') as HTMLElement).textContent = taka(m.taka);
    (this.meters.querySelector('.heat') as HTMLElement).innerHTML = s.heat > 0 ? `<span class="sr">${getLang() === 'bn' ? 'পুলিশের নজর' : 'Police heat'} ${s.heat}/5</span>` + Array.from({ length: 5 }, (_, i) => icon('star', 13, undefined, i < s.heat)).join('') : '';
  }

  refreshLabels(): void {
    this.lastMeters = { astha: -1, sotota: -1, taka: -1, bhoy: -1 };
    this.buildMeters();
  }

  clock(hour: number, day: number, season: Season): void {
    const h = Math.floor(hour);
    const mnt = Math.floor((hour - h) * 60);
    const h12 = ((h + 11) % 12) + 1;
    const ampm = getLang() === 'bn' ? (h < 5 ? 'রাত' : h < 12 ? 'সকাল' : h < 16 ? 'দুপুর' : h < 18.5 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত') : h < 12 ? 'am' : 'pm';
    const t = getLang() === 'bn' ? `${ampm} ${num(h12)}:${num(mnt).padStart(2, '০')}` : `${h12}:${String(mnt).padStart(2, '0')} ${ampm}`;
    (this.meters.querySelector('.clock') as HTMLElement).textContent = `${tr(SEASONS[season])} · ${getLang() === 'bn' ? 'দিন' : 'Day'} ${num(day)} · ${t}`;
  }

  objective(chTitle: string, n: number, text: string): void {
    this.obj.hidden = !this.hudVisible;
    const bnN = getLang() === 'bn' ? num(n) : String(n);
    this.obj.innerHTML = `<div class="ch"><span class="badge">${n > 7 ? icon('star', 14, undefined, true) : bnN}</span><span>${chTitle}</span></div><div class="txt">${text}</div><div class="meta"><div class="bar"><i></i></div><span class="cnt"></span><span class="dist"></span></div>`;
  }

  progress(done: number, total: number): void {
    const i = this.obj.querySelector('.bar i') as HTMLElement | null;
    if (i) i.style.width = `${Math.round((done / Math.max(1, total)) * 100)}%`;
    const c = this.obj.querySelector('.cnt') as HTMLElement | null;
    if (c) c.textContent = total > 1 ? `${num(done)}/${num(total)}` : '';
  }

  distance(m: number | null): void {
    const d = this.obj.querySelector('.dist') as HTMLElement | null;
    if (d) d.textContent = m === null ? '' : m < 1000 ? `${num(m)} ${getLang() === 'bn' ? 'মি' : 'm'}` : `${(m / 1000).toFixed(1)} km`;
  }

  prompt(kind: string | null, key = 'E'): void {
    if (!kind) {
      this.promptEl.hidden = true;
      return;
    }
    const p = PROMPTS[kind];
    const keyLabel = this.input.isTouch ? icon('tap', 18, getLang() === 'bn' ? 'কাজ বোতাম' : 'Act button') : key;
    this.promptEl.innerHTML = kind === 'follow' ? `${icon('flag')}${tr(p)}` : `<span class="key">${keyLabel}</span>${p ? tr(p) : kind}`;
    this.promptEl.hidden = false;
  }

  toast(text: string, secs = 3): void {
    this.toastEl.textContent = text;
    this.toastEl.hidden = false;
    this.toastEl.style.animation = 'none';
    void this.toastEl.offsetWidth;
    this.toastEl.style.animation = '';
    this.toastT = secs;
  }

  timer(s: number | null): void {
    if (s === null) {
      this.timerEl.hidden = true;
      return;
    }
    this.timerEl.hidden = false;
    const v = Math.max(0, Math.ceil(s));
    const t = `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
    this.timerEl.textContent = getLang() === 'bn' ? t.replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[+d]) : t;
    this.timerEl.classList.toggle('low', v <= 15);
  }

  hp(name: string | null, frac = 1): void {
    if (!name) {
      this.hpEl.hidden = true;
      return;
    }
    this.hpEl.hidden = false;
    (this.hpEl.querySelector('.nm') as HTMLElement).textContent = name;
    (this.hpEl.querySelector('.v') as HTMLElement).textContent = `${num(Math.round(frac * 100))}%`;
    (this.hpEl.querySelector('i') as HTMLElement).style.width = `${Math.max(0, frac * 100)}%`;
  }

  stuck(frac: number | null): void {
    if (frac === null) {
      this.stuckEl.hidden = true;
      return;
    }
    this.stuckEl.hidden = false;
    (this.stuckEl.querySelector('.t') as HTMLElement).textContent = getLang() === 'bn' ? `কাদায় চাকা আটকে গেছে! ${this.input.isTouch ? 'সামনে ঠেলো' : 'W বারবার চাপো'}` : `Wheel stuck in the mud! ${this.input.isTouch ? 'push forward' : 'tap W repeatedly'}`;
    (this.stuckEl.querySelector('i') as HTMLElement).style.width = `${Math.round(frac * 100)}%`;
  }

  /** frac 0..1; arc shows only while below full. winded turns it red and pulses. */
  stamina(frac: number, winded: boolean): void {
    const v = Math.round(frac * 100);
    const key = v + (winded ? 1000 : 0);
    if (key === this.lastStamina) return;
    this.lastStamina = key;
    const f = this.staminaEl.querySelector('.fill') as SVGPathElement;
    f.style.strokeDasharray = `${v} 100`;
    this.staminaEl.classList.toggle('full', v >= 100);
    this.staminaEl.classList.toggle('winded', winded);
    this.staminaEl.setAttribute('aria-valuenow', String(v));
  }

  hurt(): void {
    this.redEl.classList.add('on');
    setTimeout(() => this.redEl.classList.remove('on'), 160);
  }

  fade(on: boolean): Promise<void> {
    this.fadeEl.classList.toggle('on', on);
    return new Promise((r) => setTimeout(r, 520));
  }

  /** GTA-style place name when entering a village: big name, ward and union below; fades after a few seconds. */
  place(id: string, name: string, ward: number): void {
    if (id === this.lastPlace) return;
    const first = this.lastPlace === '';
    this.lastPlace = id;
    (this.placeEl.querySelector('.v') as HTMLElement).textContent = name;
    (this.placeEl.querySelector('.w') as HTMLElement).textContent = getLang() === 'bn' ? `ওয়ার্ড ${num(ward)} · নিজামপুর ইউনিয়ন` : `Ward ${ward} · Nijampur Union`;
    if (first) return;
    this.placeEl.classList.remove('on');
    void this.placeEl.offsetWidth;
    this.placeEl.classList.add('on');
    this.placeT = 3.2;
  }

  tick(dt: number): void {
    if (this.placeT > 0) {
      this.placeT -= dt;
      if (this.placeT <= 0) this.placeEl.classList.remove('on');
    }
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.toastEl.hidden = true;
    }
  }

  // ───────── minimap ─────────
  private mapCssW = 0;
  /** Sizes the minimap backing store to css width x devicePixelRatio (cap 3). Call on resize or DPR change. */
  resizeCanvases(): void {
    const css = this.mapCanvas.clientWidth;
    if (!css) return; // hidden: retried on the next minimap() call
    this.mapCssW = css;
    const px = Math.max(64, Math.round(css * Math.min(devicePixelRatio || 1, 3)));
    if (this.mapCanvas.width !== px) this.mapCanvas.width = this.mapCanvas.height = px;
  }

  private W = (x: number) => ((x + 260) / 520) * 512;
  private drawMapBackground(): HTMLCanvasElement {
    const c = el('canvas');
    // 2x backing store (drawing stays in 512 map units) so the map stays sharp at high zoom and dpr
    c.width = c.height = 1024;
    const g = c.getContext('2d')!;
    g.scale(2, 2);
    g.fillStyle = '#5b7a37';
    g.fillRect(0, 0, 512, 512);
    // paddy grid tint
    g.fillStyle = 'rgba(200,170,60,0.18)';
    for (let i = 0; i < 512; i += 12) for (let j = 0; j < 512; j += 9) if ((i + j) % 24 === 0) g.fillRect(i, j, 11, 8);
    // river
    g.strokeStyle = '#3f7f8a';
    g.lineWidth = ((RIVER_HALF_WIDTH * 2) / 520) * 512;
    g.beginPath();
    for (let z = -260; z <= 260; z += 4) {
      const x = this.W(riverX(z));
      const y = this.W(z);
      if (z === -260) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    g.fillStyle = '#3f7f8a';
    g.beginPath();
    g.arc(this.W(-104), this.W(12), 17, 0, 7);
    g.fill();
    g.strokeStyle = '#d9c08a';
    g.lineCap = 'round';
    for (const r of ROADS) {
      g.lineWidth = r === ROADS[0] || r === ROADS[1] ? 6 : 4;
      g.beginPath();
      r.forEach((p, i) => (i ? g.lineTo(this.W(p[0]), this.W(p[1])) : g.moveTo(this.W(p[0]), this.W(p[1]))));
      g.stroke();
    }
    g.fillStyle = '#c9b48a';
    WARD_HUBS.forEach((h, i) => {
      g.beginPath();
      g.arc(this.W(h[0]), this.W(h[1]), 13, 0, 7);
      g.fill();
      g.fillStyle = '#2a1f10';
      g.font = '700 14px sans-serif';
      g.textAlign = 'center';
      g.fillText(String(i + 1), this.W(h[0]), this.W(h[1]) + 5);
      g.fillStyle = '#c9b48a';
    });
    for (const h of VILLAGES.slice(9)) {
      g.fillStyle = '#c9b48a';
      g.beginPath();
      g.arc(this.W(h.at[0]), this.W(h.at[1]), 8, 0, 7);
      g.fill();
    }
    const land = (p: V2, col: string) => {
      g.fillStyle = col;
      g.fillRect(this.W(p[0]) - 6, this.W(p[1]) - 6, 12, 12);
    };
    land(LOC.upOffice as V2, '#f3dfa2');
    land(LOC.school as V2, '#c0392b');
    land(LOC.mosque as V2, '#fafafa');
    land(LOC.bazar as V2, '#e67e22');
    land(LOC.chaDokan as V2, '#ffb703');
    land(LOC.thana as V2, '#3a5a9a');
    land(LOC.kaluHouse as V2, '#f4a6c6');
    land(LOC.rahimHouse as V2, '#48cae4');
    land(LOC.boroMath as V2, '#2e8b57');
    land(LOC.devHouse as V2, '#14213d');
    return c;
  }

  minimap(px: number, pz: number, yaw: number, markers: MapMarker[], dots: MapMarker[]): void {
    if (this.mapCssW === 0) this.resizeCanvases();
    const g = this.mapCanvas.getContext('2d')!;
    const scale = 2.2; // canvas px per bg px
    // draw in a fixed 256-unit space; the backing store is css width * devicePixelRatio
    const k = this.mapCanvas.width / 256;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.save();
    g.clearRect(0, 0, 256, 256);
    g.translate(128, 128);
    g.rotate(yaw + Math.PI);
    g.scale(scale * 0.5, scale * 0.5);
    g.translate(-this.W(px), -this.W(pz));
    g.drawImage(this.mapBg, 0, 0, 512, 512);
    for (const d of dots) {
      g.fillStyle = d.color;
      g.beginPath();
      g.arc(this.W(d.x), this.W(d.z), d.size ?? 2.5, 0, 7);
      g.fill();
    }
    g.restore();
    // markers clamped to edge
    for (const m of markers) {
      const dx = this.W(m.x) - this.W(px);
      const dz = this.W(m.z) - this.W(pz);
      const c = Math.cos(yaw + Math.PI);
      const s = Math.sin(yaw + Math.PI);
      let rx = (dx * c - dz * s) * scale * 0.5;
      let rz = (dx * s + dz * c) * scale * 0.5;
      const l = Math.hypot(rx, rz);
      const edge = l > 112;
      if (edge) {
        rx = (rx / l) * 112;
        rz = (rz / l) * 112;
      }
      g.fillStyle = m.color;
      g.strokeStyle = '#000';
      g.lineWidth = 2;
      g.beginPath();
      if (edge) {
        const a = Math.atan2(rz, rx);
        g.moveTo(128 + rx + Math.cos(a) * 8, 128 + rz + Math.sin(a) * 8);
        g.lineTo(128 + rx + Math.cos(a + 2.4) * 8, 128 + rz + Math.sin(a + 2.4) * 8);
        g.lineTo(128 + rx + Math.cos(a - 2.4) * 8, 128 + rz + Math.sin(a - 2.4) * 8);
      } else g.arc(128 + rx, 128 + rz, m.size ?? 7, 0, 7);
      g.fill();
      g.stroke();
    }
    // player arrow
    g.fillStyle = '#fff';
    g.strokeStyle = '#000';
    g.beginPath();
    g.moveTo(128, 118);
    g.lineTo(136, 136);
    g.lineTo(128, 131);
    g.lineTo(120, 136);
    g.closePath();
    g.fill();
    g.stroke();
  }

  // ───────── full map ─────────
  /** Union map with the 11 villages, landmarks, objective markers and the player. Resolves when closed. */
  fullMap(px: number, pz: number, heading: number, markers: MapMarker[]): Promise<void> {
    const bn = getLang() === 'bn';
    const pct = (v: number) => `${((v + 260) / 520) * 100}%`;
    // label side: b below, l left, r right, t above (picked so nothing overlaps at map scale)
    const marks: [V2, string, string, string][] = [
      [LOC.upOffice, 'ইউনিয়ন পরিষদ', 'Union Parishad', 'l'],
      [LOC.school, 'স্কুল · ভোটকেন্দ্র', 'School · polling centre', 'l'],
      [LOC.bazar, 'হাট-বাজার', 'Hat-bazar', 'b'],
      [LOC.chaDokan, 'চায়ের দোকান', 'Tea stall', 'l'],
      [LOC.ghat, 'ঘাট', 'Ghat', 'r'],
      [LOC.thana, 'থানা', 'Police station', 'r'],
      [LOC.boroMath, 'বড় মাঠ', 'Boro Math', 'b'],
      [LOC.mosque, 'মসজিদ', 'Mosque', 'b'],
      [LOC.rahimHouse, 'রহিমের বাড়ি', "Rahim's home", 't'],
      [LOC.devHouse, 'Developers House', 'Developers House', 'b'],
      [LOC.kaluHouse, 'কালু ভাইয়ের বাড়ি', "Kalu Bhai's house", 'l'],
    ];
    const wrap = el('div', 'modal-wrap mapview');
    wrap.innerHTML = `<div class="panel mapsheet" role="dialog" aria-label="${bn ? 'ইউনিয়নের মানচিত্র' : 'Union map'}">
      <div class="maphead"><h2>${bn ? 'নিজামপুর ইউনিয়ন' : 'Nijampur Union'}</h2><span>${bn ? '৯টি ওয়ার্ড · ১১টি গ্রাম' : '9 wards · 11 villages'}</span><button class="btn" data-close>${bn ? 'বন্ধ' : 'Close'} <span class="kbd">N</span></button></div>
      <div class="mapbox"><img alt="" src="${this.mapBg.toDataURL()}"/>
      ${VILLAGES.map((v) => `<div class="vl" style="left:${pct(v.at[0])};top:${pct(v.at[1])}"><b>${bn ? v.bn : v.en}</b><small>${bn ? 'ওয়ার্ড ' + num(v.ward) : 'Ward ' + v.ward}</small></div>`).join('')}
      ${marks.map(([p, b, e, side]) => `<div class="lm ${side}" style="left:${pct(p[0])};top:${pct(p[1])}">${bn ? b : e}</div>`).join('')}
      ${markers.map((m) => `<i class="mk" style="left:${pct(m.x)};top:${pct(m.z)};background:${m.color}"></i>`).join('')}
      <svg class="me" style="left:${pct(px)};top:${pct(pz)};transform:translate(-50%,-50%) rotate(${(-heading * 180) / Math.PI + 180}deg)" viewBox="0 0 20 20" aria-label="${bn ? 'তুমি' : 'You'}"><path d="M10 2 L16 17 L10 13 L4 17 Z"/></svg>
      </div></div>`;
    this.root.appendChild(wrap);
    return new Promise((resolve) => {
      const close = () => {
        if (!wrap.isConnected) return;
        wrap.remove();
        clearInterval(iv);
        resolve();
      };
      (wrap.querySelector('[data-close]') as HTMLElement).addEventListener('click', close);
      wrap.addEventListener('click', (e) => e.target === wrap && close());
      setTimeout(() => (wrap.querySelector('[data-close]') as HTMLElement).focus(), 30);
      const iv = window.setInterval(() => {
        if (this.input.consume('map') || this.input.consume('pause') || this.input.consume('skip')) close();
      }, 40);
    });
  }

  // ───────── dialogue ─────────
  private waitAdvance(minMs: number): Promise<void> {
    return new Promise((resolve) => {
      const start = performance.now();
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearInterval(iv);
        this.dlg.removeEventListener('pointerdown', click);
        resolve();
      };
      const click = () => {
        if (performance.now() - start > 250) finish();
      };
      this.dlg.addEventListener('pointerdown', click);
      const iv = window.setInterval(() => {
        const keys = this.input.consume('interact') || this.input.consume('skip') || this.input.consume('jump');
        if (keys && performance.now() - start > 250) finish();
        if (performance.now() - start > minMs) finish();
      }, 30);
      this.skipResolve = finish;
    });
  }

  skipLine(): void {
    this.skipResolve?.();
  }

  async line(speaker: string, text: string, holdMs: number): Promise<void> {
    this.dlg.hidden = false;
    this.root.classList.add('letterbox');
    const name = NAMES[speaker] ? tr(NAMES[speaker]) : speaker;
    const portrait = this.portraits[speaker] ?? this.portraits.villager ?? '';
    this.dlg.innerHTML = `<div class="portrait" style="background-image:url('${portrait}')"></div><div><div class="who">${name}</div><div class="line">${text}</div></div><div class="hint">${this.input.isTouch ? (getLang() === 'bn' ? 'ছুঁয়ে এগোও' : 'tap to continue') : getLang() === 'bn' ? 'E / Enter চাপো' : 'press E / Enter'}</div>`;
    await this.waitAdvance(holdMs);
  }

  choose(speaker: string, prompt: string, options: { text: string; fx?: string }[]): Promise<number> {
    this.dlg.hidden = false;
    this.root.classList.add('letterbox');
    const name = NAMES[speaker] ? tr(NAMES[speaker]) : speaker;
    const portrait = this.portraits[speaker] ?? '';
    this.dlg.innerHTML = `<div class="portrait" style="background-image:url('${portrait}')"></div><div><div class="who">${name}</div><div class="line">${prompt}</div><div class="choices"></div></div>`;
    const box = this.dlg.querySelector('.choices') as HTMLElement;
    return new Promise((resolve) => {
      let done = false;
      const pick = (i: number) => {
        if (done) return;
        done = true;
        clearInterval(iv);
        resolve(i);
      };
      options.forEach((o, i) => {
        const b = el('button', 'choice', `<span class="key">${i + 1}</span><span>${o.text}</span>${o.fx ? `<span class="fx">${o.fx}</span>` : ''}`);
        b.addEventListener('click', () => pick(i));
        box.appendChild(b);
      });
      (box.firstChild as HTMLElement)?.focus();
      const iv = window.setInterval(() => {
        (['choice1', 'choice2', 'choice3'] as Action[]).forEach((a, i) => {
          if (i < options.length && this.input.consume(a)) pick(i);
        });
      }, 30);
    });
  }

  endDialogue(): void {
    this.dlg.hidden = true;
    this.dlg.innerHTML = '';
    this.root.classList.remove('letterbox');
  }

  // ───────── generic modal ─────────
  modal(html: string, buttons: { label: string; primary?: boolean; danger?: boolean }[], cls = ''): Promise<number> {
    const wrap = el('div', 'modal-wrap');
    const m = el('div', `panel modal ${cls}`, html);
    const row = el('div', 'row');
    wrap.appendChild(m);
    m.appendChild(row);
    this.root.appendChild(wrap);
    return new Promise((resolve) => {
      buttons.forEach((b, i) => {
        const btn = el('button', `btn ${b.primary ? 'primary' : ''} ${b.danger ? 'danger' : ''}`, b.label);
        btn.addEventListener('click', () => {
          wrap.remove();
          resolve(i);
        });
        row.appendChild(btn);
        if (i === 0) setTimeout(() => btn.focus(), 30);
      });
      const iv = window.setInterval(() => {
        if (!wrap.isConnected) return clearInterval(iv);
        if (this.input.consume('skip') || this.input.consume('interact')) {
          clearInterval(iv);
          wrap.remove();
          resolve(0);
        }
      }, 40);
    });
  }

  overlay(cls: string, html: string): HTMLElement {
    const e = el('div', cls, html);
    this.root.appendChild(e);
    return e;
  }

  // ───────── touch controls ─────────
  buildTouch(onAction: (a: Action) => void): void {
    const t = el('div', 'touch');
    const joy = el('div', 'joy interactive', '<div class="knob"></div>');
    const knob = joy.querySelector('.knob') as HTMLElement;
    let pid = -1;
    let cx = 0;
    let cy = 0;
    const R = 60;
    const moveTo = (x: number, y: number) => {
      let dx = x - cx;
      let dy = y - cy;
      const l = Math.hypot(dx, dy);
      if (l > R) {
        dx = (dx / l) * R;
        dy = (dy / l) * R;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.input.touchMove.x = dx / R;
      this.input.touchMove.y = -dy / R;
      this.input.touchMove.active = true;
    };
    const end = () => {
      pid = -1;
      knob.style.transform = '';
      this.input.touchMove.active = false;
      this.input.touchMove.x = this.input.touchMove.y = 0;
    };
    joy.addEventListener('pointerdown', (e) => {
      pid = e.pointerId;
      const r = joy.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      joy.setPointerCapture(e.pointerId);
      moveTo(e.clientX, e.clientY);
    });
    joy.addEventListener('pointermove', (e) => e.pointerId === pid && moveTo(e.clientX, e.clientY));
    joy.addEventListener('pointerup', end);
    joy.addEventListener('pointercancel', end);
    joy.addEventListener('lostpointercapture', end);
    const btns = el('div', 'tbtns');
    const L = (bn: string, en: string) => (getLang() === 'bn' ? bn : en);
    // positions in a 230x210 box (scaled down by CSS on short screens); thumb arc around Punch
    const compact = innerHeight <= 520;
    const k = compact ? 0.84 : 1;
    const defs: [Action | 'run' | 'crouch', string, number, number, string][] = (
      [
        ['punch', L('ঘুষি', 'Punch'), 150, 120, 'big'],
        ['push', L('ধাক্কা', 'Push'), 78, 140, ''],
        ['lathi', L('লাঠি', 'Lathi'), 162, 44, ''],
        ['interact', L('কাজ', 'Act'), 88, 66, ''],
        ['jump', L('লাফ', 'Jump'), 14, 156, 'small'],
        ['run', L('দৌড়', 'Sprint'), 12, 92, 'small'],
        ['vehicle', L('গাড়ি', 'Ride'), 24, 30, 'small'],
        ['crouch', L('নিচু', 'Crouch'), 102, 4, 'small'],
      ] as [Action | 'run' | 'crouch', string, number, number, string][]
    ).map(([a, l, x, y, c]) => [a, l, Math.round(x * k), Math.round(y * k), c]);
    for (const [a, label, x, y, cls] of defs) {
      const b = el('button', `tb ${cls}`, label);
      b.setAttribute('aria-label', label);
      b.style.left = `${x}px`;
      b.style.top = `${y}px`;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        if (a === 'run') {
          this.input.touchRun = !this.input.touchRun;
          b.classList.toggle('on', this.input.touchRun);
        } else if (a === 'crouch') {
          this.input.touchCrouch = !this.input.touchCrouch;
          b.classList.toggle('on', this.input.touchCrouch);
        } else onAction(a);
      };
      b.addEventListener('pointerdown', down);
      btns.appendChild(b);
    }
    t.append(joy, btns);
    this.root.insertBefore(t, this.root.firstChild);
    this.touch = t;
  }
}
