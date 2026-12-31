// Title, pause, settings, meme board, character wheel, chapter select and share card.
import { getLang, num, setLang, taka, tr } from '../core/i18n';
import type { Settings } from '../core/save';
import { CHAPTERS } from '../data/story';
import { MEMES } from '../data/cast';
import { BRAND } from '../data/brand';
import type { CharId, EndingId, GameState } from '../game/state';
import { ALL_CHARS } from '../game/state';
import { NAMES, ROLES, type UI } from './hud';
import type { Audio } from '../audio/audio';
import { icon } from './icons';
import { canInstall, onInstallChange, promptInstall } from './pwa';

const L = (bn: string, en: string) => (getLang() === 'bn' ? bn : en);

function wrap(ui: UI, inner: string, cls = 'panel modal'): { w: HTMLElement; m: HTMLElement } {
  const w = document.createElement('div');
  w.className = 'modal-wrap';
  const m = document.createElement('div');
  m.className = cls;
  m.innerHTML = inner;
  w.appendChild(m);
  ui.root.appendChild(w);
  return { w, m };
}

export function loadingScreen(ui: UI): { set(f: number, label: string): void; done(): void } {
  const e = ui.overlay('loading', `<div style="text-align:center"><div style="font-size:30px;font-weight:800">${BRAND.name}</div><div class="lbl" style="font-size:15px;color:var(--ink-dim);margin-top:6px"></div><div class="bar"><i></i></div></div>`);
  return {
    set(f, label) {
      (e.querySelector('i') as HTMLElement).style.width = `${Math.round(f * 100)}%`;
      (e.querySelector('.lbl') as HTMLElement).textContent = label;
    },
    done() {
      e.remove();
    },
  };
}

export type TitleChoice = 'continue' | 'new' | 'chapters' | 'settings';

export function titleScreen(ui: UI, hasSave: boolean, onLangToggle: () => void): Promise<TitleChoice> {
  return new Promise((resolve) => {
    const render = () => {
      const html = `<div class="logo">Village <span>GTA</span></div>
      <div class="stripe"></div>
      <div class="sub"><b style="color:#fff">${tr(BRAND.subtitle)}</b><br/>${L('নিজামপুর ইউনিয়নে হাঁটো, দৌড়াও, রিকশা চালাও, মারামারি সামলাও আর ভোটে জেতো। তারপর হিসাব দাও।', 'Walk, run, ride rickshaws, survive brawls and win the vote in Nijampur Union. Then answer for it.')}</div>
      <div class="menu">
        ${hasSave ? `<button class="btn primary" data-a="continue">${icon('play')}${L('চালিয়ে যাও', 'Continue')}</button>` : ''}
        <button class="btn ${hasSave ? '' : 'primary'}" data-a="new">${icon('plus')}${L('নতুন খেলা', 'New game')}</button>
        ${hasSave ? `<button class="btn" data-a="chapters">${icon('chapters')}${L('অধ্যায় বাছাই', 'Chapter select')}</button>` : ''}
        <button class="btn" data-a="settings">${icon('settings')}${L('সেটিংস', 'Settings')}</button>
        <button class="btn" data-a="lang">${icon('lang')}${L('English', 'বাংলা')}</button>
        ${canInstall() ? `<button class="btn" data-a="install">${icon('download')}${L('অ্যাপ হিসেবে ইনস্টল করো', 'Install as an app')}</button>` : ''}
      </div>
      <div class="foot">${L('কাল্পনিক গ্রাম, কাল্পনিক চরিত্র। কোনো বাস্তব দল বা ব্যক্তির সাথে মিল কাকতালীয়।', 'Fictional village and characters. No real parties or people.')}<br/>${L('কণ্ঠ: edge-tts দিয়ে তৈরি মৌলিক সংলাপ', 'Voices: original lines generated with edge-tts')}</div>`;
      el.innerHTML = html;
      el.querySelectorAll('button').forEach((b) =>
        b.addEventListener('click', () => {
          const a = (b as HTMLElement).dataset.a!;
          if (a === 'lang') {
            onLangToggle();
            render();
            return;
          }
          if (a === 'install') {
            void promptInstall().then(render);
            return;
          }
          el.remove();
          resolve(a as TitleChoice);
        }),
      );
      (el.querySelector('button') as HTMLElement)?.focus();
    };
    const el = ui.overlay('title', '');
    render();
    const off = onInstallChange(() => el.isConnected ? render() : off());
  });
}

const QNAME: Record<string, [string, string]> = { low: ['কম', 'Low'], medium: ['মাঝারি', 'Med'], high: ['বেশি', 'High'] };

/** effective() returns the level Auto currently resolves to, shown as "Auto (High)". */
export function settingsMenu(ui: UI, s: Settings, apply: (s: Settings) => void, effective?: () => string): Promise<void> {
  return new Promise((resolve) => {
    const seg = (key: keyof Settings, opts: [string, string][]) =>
      `<span class="seg">${opts.map(([v, lbl]) => `<button data-k="${key}" data-v="${v}" class="${String(s[key]) === v ? 'on' : ''}">${lbl}</button>`).join('')}</span>`;
    const range = (key: keyof Settings, min: number, max: number, step: number) => `<input type="range" min="${min}" max="${max}" step="${step}" data-r="${key}" value="${s[key]}"/>`;
    const autoLabel = () => {
      const e = effective?.();
      return e && QNAME[e] ? `${L('অটো', 'Auto')} (${L(QNAME[e][0], QNAME[e][1])})` : L('অটো', 'Auto');
    };
    const html = `<h2>${L('সেটিংস', 'Settings')}</h2>
      <div class="set-row"><span>${L('ভাষা', 'Language')}</span>${seg('lang', [['bn', 'বাংলা'], ['en', 'English']])}</div>
      <div class="set-row"><span>${L('গ্রাফিক্স', 'Graphics')}</span>${seg('quality', [['auto', autoLabel()], ['low', L('কম', 'Low')], ['medium', L('মাঝারি', 'Med')], ['high', L('বেশি', 'High')]])}</div>
      <div class="set-row"><span>${L('মূল ভলিউম', 'Master volume')}</span>${range('master', 0, 1, 0.05)}</div>
      <div class="set-row"><span>${L('মিউজিক', 'Music')}</span>${range('music', 0, 1, 0.05)}</div>
      <div class="set-row"><span>${L('কণ্ঠ', 'Voices')}</span>${range('voice', 0, 1, 0.05)}</div>
      <div class="set-row"><span>${L('ক্যামেরা সংবেদনশীলতা', 'Camera sensitivity')}</span>${range('sensitivity', 0.3, 2.5, 0.1)}</div>
      <div class="set-row"><span>${L('Y উল্টো', 'Invert Y')}</span>${seg('invertY', [['false', L('না', 'No')], ['true', L('হ্যাঁ', 'Yes')]])}</div>
      <div class="set-row"><span>${L('ক্যামেরার নড়াচড়া', 'Camera motion')}</span>${seg('calmCamera', [['false', L('সিনেমাটিক', 'Cinematic')], ['true', L('শান্ত', 'Reduced')]])}</div>
      <div class="set-row"><span>${L('কম্পন (ফোন)', 'Vibration (phone)')}</span>${seg('haptics', [['true', L('চালু', 'On')], ['false', L('বন্ধ', 'Off')]])}</div>
      <div class="row"><button class="btn primary" data-close>${L('ঠিক আছে', 'Done')}</button></div>`;
    const { w, m } = wrap(ui, html);
    m.querySelectorAll('.seg button').forEach((b) =>
      b.addEventListener('click', () => {
        const k = (b as HTMLElement).dataset.k as keyof Settings;
        const v = (b as HTMLElement).dataset.v!;
        (s as unknown as Record<string, unknown>)[k] = v === 'true' ? true : v === 'false' ? false : v;
        b.parentElement!.querySelectorAll('button').forEach((o) => o.classList.toggle('on', o === b));
        apply(s);
        const au = m.querySelector('button[data-k="quality"][data-v="auto"]');
        if (au) au.textContent = autoLabel();
      }),
    );
    m.querySelectorAll('input[type=range]').forEach((r) =>
      r.addEventListener('input', () => {
        (s as unknown as Record<string, number>)[(r as HTMLInputElement).dataset.r!] = +(r as HTMLInputElement).value;
        apply(s);
      }),
    );
    (m.querySelector('[data-close]') as HTMLElement).onclick = () => {
      w.remove();
      resolve();
    };
  });
}

export type PauseChoice = 'resume' | 'settings' | 'save' | 'chapters' | 'memes' | 'title' | 'help';

export function pauseMenu(ui: UI, s: GameState): Promise<PauseChoice> {
  return new Promise((resolve) => {
    const ch = CHAPTERS[s.chapter - 1];
    const hrs = Math.floor(s.playSeconds / 3600);
    const mins = Math.floor((s.playSeconds % 3600) / 60);
    const sideTotal = s.side.tea + s.side.race + s.side.fish + s.side.football;
    const html = `<h2>${L('বিরতি', 'Paused')}</h2>
      <p class="meta"><b>${ch ? `${L('অধ্যায়', 'Chapter')} ${num(ch.n)} · ${tr(ch.title)}` : L('মুক্ত ঘোরাঘুরি', 'Free roam')}</b><br/>${L('খেলার সময়', 'Play time')}: ${num(hrs)}${L('ঘ', 'h')} ${num(mins)}${L('মি', 'm')} · ${L('কিসসা', 'Stories')} ${num(s.collected.length)}/২৭ · ${L('সাইড মিশন লেভেল', 'Side mission levels')} ${num(sideTotal)}/৪০ · ${L('প্রতিশ্রুতি', 'Promises')} ${num(s.promises.length)}</p>
      <div class="row actions">
        <button class="btn primary" data-a="resume">${icon('play')}${L('চালিয়ে যাও', 'Resume')}</button>
        <button class="btn" data-a="save">${icon('save')}${L('সেভ করো', 'Save game')}</button>
        <button class="btn" data-a="chapters">${icon('chapters')}${L('অধ্যায় বাছাই', 'Chapter select')}</button>
        <button class="btn" data-a="memes">${icon('speaker')}${L('মিম সাউন্ডবোর্ড', 'Meme soundboard')}</button>
        <button class="btn" data-a="help">${icon('keyboard')}${L('নিয়ন্ত্রণ', 'Controls')}</button>
        <button class="btn" data-a="settings">${icon('settings')}${L('সেটিংস', 'Settings')}</button>
        <button class="btn danger" data-a="title">${icon('exit')}${L('মূল মেনু', 'Main menu')}</button>
      </div>`;
    const { w, m } = wrap(ui, html);
    m.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        w.remove();
        resolve((b as HTMLElement).dataset.a as PauseChoice);
      }),
    );
    (m.querySelector('button') as HTMLElement).focus();
  });
}

export function helpPanel(ui: UI, touch: boolean): Promise<void> {
  const rows = touch
    ? [
        [L('বাম জয়স্টিক', 'Left joystick'), L('হাঁটা / দৌড় (পুরো ঠেললে দৌড়)', 'Walk / run (push fully to run)')],
        [L('ডান পাশে টেনে', 'Drag right side'), L('ক্যামেরা ঘোরাও', 'Rotate camera')],
        [L('ঘুষি · ধাক্কা · লাঠি', 'Punch · Push · Lathi'), L('মারামারি', 'Fighting')],
        [L('কাজ', 'Act'), L('কথা, পোস্টার, ত্রাণ, ইত্যাদি', 'Talk, posters, relief and more')],
        [L('গাড়ি', 'Ride'), L('সাইকেল / রিকশা / সিএনজিতে ওঠা-নামা', 'Get on/off cycle, rickshaw, CNG')],
        [icon('switch', 16, L('চরিত্র বদল', 'Switch')), L('চরিত্র বদল', 'Switch character')],
        [icon('map', 16, L('মানচিত্র', 'Map')), L('মিনিম্যাপ ছুঁয়ে পুরো মানচিত্র', 'Tap the minimap for the full map')],
      ]
    : [
        ['W A S D', L('হাঁটা', 'Walk')], ['Shift', L('দৌড়', 'Run')], ['Space', L('লাফ', 'Jump')], ['C', L('নিচু হয়ে চলা', 'Crouch')],
        [L('মাউস', 'Mouse'), L('ক্যামেরা (ক্লিক করে লক)', 'Camera (click to lock)')], ['J / ' + L('বাম ক্লিক', 'Left click'), L('ঘুষি', 'Punch')],
        ['K / ' + L('ডান ক্লিক', 'Right click'), L('ধাক্কা', 'Push')], ['L', L('লাঠি', 'Lathi swing')], ['E', L('কথা / কাজ', 'Talk / interact')],
        ['F', L('গাড়ি, বাইক বা নৌকায় ওঠা-নামা', 'Get on / off a vehicle, bike or boat')], ['N', L('মানচিত্র', 'Map')], ['H', L('বেল / হর্ন', 'Bell / horn')], ['Tab', L('চরিত্র বদল', 'Switch character')],
        ['M', L('মিম সাউন্ড', 'Meme sounds')], ['Esc / P', L('বিরতি', 'Pause')], ['1 2 3', L('উত্তর বাছাই', 'Pick an answer')],
      ];
  return ui.modal(`<h2>${L('কীভাবে খেলবে', 'How to play')}</h2><table class="result-table">${rows.map((r) => `<tr><td><span class="key" style="min-width:auto">${r[0]}</span></td><td style="text-align:left">${r[1]}</td></tr>`).join('')}</table>`, [{ label: L('বুঝেছি', 'Got it'), primary: true }]).then(() => undefined);
}

export function memeBoard(ui: UI, audio: Audio): Promise<void> {
  return new Promise((resolve) => {
    const html = `<h2>${L('মিম সাউন্ডবোর্ড', 'Meme soundboard')}</h2><p class="meta">${L('সব কণ্ঠ এই গেমের জন্য লেখা মৌলিক সংলাপ, edge-tts দিয়ে তৈরি।', 'All original lines written for this game, voiced with edge-tts.')}</p>
    <div class="memes">${MEMES.map((m) => `<button class="btn" data-id="${m.id}">${icon('speaker', 16)}${tr(m)}</button>`).join('')}</div><div class="row"><button class="btn primary" data-close>${L('বন্ধ', 'Close')}</button></div>`;
    const { w, m } = wrap(ui, html);
    m.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => void audio.voice((b as HTMLElement).dataset.id)));
    (m.querySelector('[data-close]') as HTMLElement).onclick = () => {
      w.remove();
      resolve();
    };
  });
}

export function charWheel(ui: UI, unlocked: CharId[], active: CharId): Promise<CharId | null> {
  return new Promise((resolve) => {
    const e = ui.overlay('wheel', '<div class="ring"></div>');
    const ring = e.querySelector('.ring') as HTMLElement;
    ALL_CHARS.forEach((c, i) => {
      const a = (i / ALL_CHARS.length) * Math.PI * 2 - Math.PI / 2;
      const b = document.createElement('button');
      const locked = !unlocked.includes(c);
      b.className = `slot ${c === active ? 'active' : ''} ${locked ? 'locked' : ''}`;
      b.style.left = `${50 + Math.cos(a) * 38}%`;
      b.style.top = `${50 + Math.sin(a) * 38}%`;
      b.innerHTML = `<img alt="" src="${ui.portraits[c] ?? ''}"/>${tr(NAMES[c])}<small>${locked ? L('গল্পে আনলক হবে', 'Unlocks in story') : tr(ROLES[c])}</small>`;
      b.disabled = locked;
      b.onclick = () => {
        e.remove();
        resolve(c);
      };
      ring.appendChild(b);
    });
    e.addEventListener('click', (ev) => {
      if (ev.target === e) {
        e.remove();
        resolve(null);
      }
    });
    const onKey = (ev: KeyboardEvent) => {
      if (ev.code === 'Escape' || ev.code === 'Tab') {
        ev.preventDefault();
        window.removeEventListener('keydown', onKey);
        if (e.isConnected) {
          e.remove();
          resolve(null);
        }
      }
      const n = +ev.key;
      if (n >= 1 && n <= 6) {
        const c = ALL_CHARS[n - 1];
        if (unlocked.includes(c)) {
          window.removeEventListener('keydown', onKey);
          e.remove();
          resolve(c);
        }
      }
    };
    setTimeout(() => window.addEventListener('keydown', onKey), 50);
  });
}

export function chapterSelect(ui: UI, maxChapter: number): Promise<number | null> {
  return new Promise((resolve) => {
    const html = `<h2>${L('অধ্যায় বাছাই', 'Chapter select')}</h2><p class="meta">${L('যেকোনো খোলা অধ্যায় আবার খেলো', 'Replay any unlocked chapter')}</p>
    <div class="row" style="flex-direction:column;align-items:stretch">${CHAPTERS.map((c) => `<button class="btn" data-n="${c.n}" ${c.n > maxChapter ? 'disabled' : ''} style="justify-content:flex-start">${num(c.n)} · ${tr(c.title)} <span style="font-weight:400;color:var(--ink-dim);font-size:13px;margin-left:auto">${c.n > maxChapter ? icon('lock', 16, L('বন্ধ', 'Locked')) : tr(c.tagline).slice(0, 38) + '…'}</span></button>`).join('')}
    <button class="btn" data-n="0">${L('বাতিল', 'Cancel')}</button></div>`;
    const { w, m } = wrap(ui, html);
    m.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        w.remove();
        const n = +(b as HTMLElement).dataset.n!;
        resolve(n || null);
      }),
    );
  });
}

export function noteCard(ui: UI, title: string, body: string): Promise<number> {
  return ui.modal(`<h2 class="with-ico">${icon('book', 22)}${title}</h2><p>${body}</p><p class="meta">${L('জানো কি? তথ্যগুলো সাধারণ; নিয়ম বদলাতে পারে, সরকারি সূত্র দেখে নিও।', 'Did you know? General information; rules change, so check official sources.')}</p>`, [{ label: L('বুঝেছি', 'Got it'), primary: true }]);
}

export function chapterCard(ui: UI, n: number, title: string, tagline: string): Promise<void> {
  return new Promise((resolve) => {
    const e = ui.overlay('chapter-card', `<div class="inner"><div class="t">${title}</div><div class="n">${L('অধ্যায়', 'Chapter')} ${num(n)}</div><div class="g">${tagline}</div></div>`);
    const done = () => {
      if (!e.isConnected) return;
      e.remove();
      resolve();
    };
    e.addEventListener('click', done);
    setTimeout(done, 3600);
  });
}

const ENDING_TITLES: Record<EndingId, [string, string, string, string]> = {
  soth: ['সৎ চেয়ারম্যান', 'The Honest Chairman', 'নিজামপুরের মানুষ এখনো হাশেম মামার দোকানে আপনার নাম নেয়, ভালো কথায়।', 'At Hashem Mama\'s stall they still say your name, kindly.'],
  takamara: ['টাকা মারা চেয়ারম্যান', 'The Money-Grabbing Chairman', 'পকেট ভরেছে, কিন্তু রাস্তায় বের হলে মানুষ চোখ সরিয়ে নেয়।', 'Your pockets are full, but people look away when you pass.'],
  jail: ['জেল', 'Jail', 'থানার চা খেতে খেতে পাশের সেলে কালু ভাইয়ের সাথে গল্প।', 'Sipping station tea, chatting with Kalu Bhai in the next cell.'],
};

export function drawShareCard(s: GameState, ending: EndingId, portrait: HTMLImageElement | null): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, 1350);
  bg.addColorStop(0, ending === 'soth' ? '#0f3d2e' : ending === 'jail' ? '#2a1a1a' : '#3a2a0a');
  bg.addColorStop(1, '#0b1210');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1080, 1350);
  const stripes = ['#e63946', '#ffb703', '#2a9d8f', '#6a994e', '#3a86ff'];
  stripes.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect((i * 1080) / 5, 0, 1080 / 5, 18);
    g.fillRect((i * 1080) / 5, 1332, 1080 / 5, 18);
  });
  g.textAlign = 'center';
  g.fillStyle = '#ffb703';
  g.font = '800 64px "Hind Siliguri", sans-serif';
  g.fillText(BRAND.name, 540, 120);
  g.fillStyle = '#c9c2ae';
  g.font = '500 34px "Hind Siliguri", sans-serif';
  g.fillText(tr(BRAND.subtitle), 540, 172);
  if (portrait) {
    g.save();
    g.beginPath();
    g.arc(540, 420, 190, 0, Math.PI * 2);
    g.clip();
    g.drawImage(portrait, 350, 230, 380, 380);
    g.restore();
    g.lineWidth = 10;
    g.strokeStyle = '#ffb703';
    g.beginPath();
    g.arc(540, 420, 190, 0, Math.PI * 2);
    g.stroke();
  }
  const t = ENDING_TITLES[ending];
  g.fillStyle = '#ffffff';
  g.font = '800 92px "Hind Siliguri", sans-serif';
  g.fillText(getLang() === 'bn' ? t[0] : t[1], 540, 720);
  g.fillStyle = '#e8e2d0';
  g.font = '500 36px "Hind Siliguri", sans-serif';
  wrapText(g, getLang() === 'bn' ? t[2] : t[3], 540, 790, 900, 48);
  const meters: [string, string, number, string][] = [
    [L('আস্থা', 'Trust'), '#ffb703', s.meters.astha, num(s.meters.astha)],
    [L('সততা', 'Honesty'), '#52b788', s.meters.sotota, num(s.meters.sotota)],
    [L('ভয়', 'Fear'), '#e5383b', s.meters.bhoy, num(s.meters.bhoy)],
  ];
  meters.forEach(([lbl, col, v, txt], i) => {
    const y = 930 + i * 80;
    g.textAlign = 'left';
    g.fillStyle = '#c9c2ae';
    g.font = '600 34px "Hind Siliguri", sans-serif';
    g.fillText(lbl, 140, y + 12);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(340, y - 14, 520, 30);
    g.fillStyle = col;
    g.fillRect(340, y - 14, (520 * v) / 100, 30);
    g.fillStyle = '#fff';
    g.textAlign = 'right';
    g.fillText(txt, 950, y + 12);
  });
  g.textAlign = 'center';
  g.fillStyle = '#f4d35e';
  g.font = '700 40px "Hind Siliguri", sans-serif';
  g.fillText(`${L('টাকা', 'Money')}: ${taka(s.meters.taka)}   ·   ${L('ভোট', 'Votes')}: ${num(s.votes?.rahim ?? 0)}`, 540, 1200);
  g.fillStyle = '#c9c2ae';
  g.font = '500 30px "Hind Siliguri", sans-serif';
  g.fillText(BRAND.hashtag, 540, 1270);
  return c;
}

function wrapText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number): void {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = test;
  }
  g.fillText(line, x, y);
}

export async function endingScreen(ui: UI, s: GameState, ending: EndingId, portrait: string): Promise<'roam' | 'title'> {
  const img = new Image();
  img.src = portrait;
  await new Promise((r) => {
    img.onload = r;
    img.onerror = r;
    setTimeout(r, 400);
  });
  const card = drawShareCard(s, ending, img.complete && img.naturalWidth ? img : null);
  const url = card.toDataURL('image/png');
  const t = ENDING_TITLES[ending];
  return new Promise((resolve) => {
    const html = `<h2>${getLang() === 'bn' ? t[0] : t[1]}</h2><p class="meta">${L('শেষ', 'The End')} · ${BRAND.name}</p><div class="share"><img alt="share card" src="${url}"/></div>
    <div class="row"><button class="btn primary" data-a="share">${icon('share')}${L('শেয়ার করো', 'Share')}</button><a class="btn interactive" download="village-gta-${ending}.png" href="${url}">${icon('download')}${L('ছবি নামাও', 'Download')}</a>
    <button class="btn" data-a="roam">${L('গ্রামে ঘুরতে থাকো', 'Keep exploring')}</button><button class="btn" data-a="title">${L('মূল মেনু', 'Main menu')}</button></div>`;
    const { w, m } = wrap(ui, html);
    (m.querySelector('[data-a="share"]') as HTMLElement).onclick = async () => {
      try {
        const blob = await (await fetch(url)).blob();
        const file = new File([blob], `village-gta-${ending}.png`, { type: 'image/png' });
        const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
        if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) await nav.share({ files: [file], title: BRAND.name, text: `${getLang() === 'bn' ? t[0] : t[1]} ${BRAND.hashtag}` });
        else if (nav.share) await nav.share({ title: BRAND.name, text: `${getLang() === 'bn' ? t[0] : t[1]} ${BRAND.hashtag}`, url: location.href });
        else ui.toast(L('ছবিটা নামিয়ে শেয়ার করো', 'Download the image to share it'));
      } catch {
        /* user cancelled */
      }
    };
    m.querySelectorAll('[data-a="roam"],[data-a="title"]').forEach((b) =>
      b.addEventListener('click', () => {
        w.remove();
        resolve((b as HTMLElement).dataset.a as 'roam' | 'title');
      }),
    );
  });
}

export function toggleLang(): void {
  setLang(getLang() === 'bn' ? 'en' : 'bn');
}
