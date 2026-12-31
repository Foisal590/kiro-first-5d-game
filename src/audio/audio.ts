// WebAudio engine: procedural ambience, folk music and SFX, plus build-time edge-tts voice clips.
export type Sfx =
  | 'punch' | 'whoosh' | 'lathi' | 'push' | 'fall' | 'bell' | 'horn' | 'siren' | 'whistle' | 'click' | 'poster'
  | 'coin' | 'splash' | 'cheer' | 'boo' | 'thunder' | 'goal' | 'step' | 'mud' | 'switch' | 'note' | 'success' | 'fail' | 'kick' | 'cast' | 'bite';

export type MusicMode = 'title' | 'explore' | 'tension' | 'miking' | 'song' | null;

const BASE = import.meta.env.BASE_URL ?? './';

export class Audio {
  ctx: AudioContext | null = null;
  master!: GainNode;
  music!: GainNode;
  sfxBus!: GainNode;
  voiceBus!: GainNode;
  amb!: GainNode;
  private noise!: AudioBuffer;
  private clips = new Map<string, AudioBuffer>();
  private manifest: Set<string> | null = null;
  private ambNodes: { wind: GainNode; rain: GainNode; river: GainNode; crowd: GainNode; crickets: GainNode; engine: GainNode; engineOsc: OscillatorNode } | null = null;
  private mode: MusicMode = null;
  private beat = 0;
  private nextT = 0;
  private birdsT = 0;
  private voiceSrc: AudioBufferSourceNode | null = null;
  vol = { master: 0.9, music: 0.55, voice: 1 };
  muted = false;
  private chantIdx = 0;

  async loadManifest(): Promise<void> {
    try {
      const r = await fetch(`${BASE}voices/manifest.json`);
      const j = await r.json();
      this.manifest = new Set(Object.keys(j.clips ?? {}));
    } catch {
      this.manifest = new Set();
    }
  }

  hasVoice(id: string): boolean {
    return !!this.manifest?.has(id);
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = new AC();
    this.ctx = c;
    this.master = c.createGain();
    this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    comp.connect(this.master);
    this.music = c.createGain();
    this.sfxBus = c.createGain();
    this.voiceBus = c.createGain();
    this.amb = c.createGain();
    for (const g of [this.music, this.sfxBus, this.voiceBus, this.amb]) g.connect(comp);
    this.applyVolumes();
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.startAmbience();
    window.setInterval(() => this.schedule(), 60);
  }

  applyVolumes(): void {
    if (!this.ctx) return;
    const m = this.muted ? 0 : this.vol.master;
    this.master.gain.value = m;
    this.music.gain.value = this.vol.music * 0.5;
    this.voiceBus.gain.value = this.vol.voice * 1.1;
    this.sfxBus.gain.value = 0.7;
    this.amb.gain.value = 0.5;
  }

  private noiseSrc(loop = true): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise;
    s.loop = loop;
    return s;
  }

  private startAmbience(): void {
    const c = this.ctx!;
    const mk = (type: BiquadFilterType, f: number, q = 0.7) => {
      const src = this.noiseSrc();
      const flt = c.createBiquadFilter();
      flt.type = type;
      flt.frequency.value = f;
      flt.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(flt).connect(g).connect(this.amb);
      src.start();
      return g;
    };
    const wind = mk('lowpass', 400);
    const rain = mk('highpass', 1800);
    const river = mk('lowpass', 700);
    const crowd = mk('bandpass', 900, 1.2);
    // crickets: amplitude-modulated high sine
    const cr = c.createOscillator();
    cr.frequency.value = 4400;
    const lfo = c.createOscillator();
    lfo.frequency.value = 28;
    const lfoG = c.createGain();
    lfoG.gain.value = 0.5;
    const crG = c.createGain();
    crG.gain.value = 0;
    const am = c.createGain();
    am.gain.value = 0.5;
    lfo.connect(lfoG).connect(am.gain);
    cr.connect(am).connect(crG).connect(this.amb);
    cr.start();
    lfo.start();
    // engine hum for CNG / van
    const eo = c.createOscillator();
    eo.type = 'sawtooth';
    eo.frequency.value = 60;
    const ef = c.createBiquadFilter();
    ef.type = 'lowpass';
    ef.frequency.value = 500;
    const eg = c.createGain();
    eg.gain.value = 0;
    eo.connect(ef).connect(eg).connect(this.sfxBus);
    eo.start();
    this.ambNodes = { wind, rain, river, crowd, crickets: crG, engine: eg, engineOsc: eo };
  }

  ambience(p: { night: number; rain: number; river: number; crowd: number; engine: number; dt: number }): void {
    if (!this.ctx || !this.ambNodes) return;
    const t = this.ctx.currentTime;
    const a = this.ambNodes;
    const set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, t, 0.5);
    set(a.wind, 0.05 + p.rain * 0.1);
    set(a.rain, p.rain * 0.35);
    set(a.river, p.river * 0.12);
    set(a.crowd, p.crowd * 0.14);
    set(a.crickets, p.night * 0.012 * (1 - p.rain));
    a.engine.gain.setTargetAtTime(p.engine > 0 ? 0.05 + p.engine * 0.04 : 0, t, 0.1);
    a.engineOsc.frequency.setTargetAtTime(50 + p.engine * 70, t, 0.1);
    // birds by day
    this.birdsT -= p.dt;
    if (this.birdsT < 0 && p.night < 0.5 && p.rain < 0.4) {
      this.birdsT = 1.5 + Math.random() * 4;
      this.bird();
    }
  }

  private bird(): void {
    const c = this.ctx!;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    const base = 2200 + Math.random() * 1800;
    const n = 2 + Math.floor(Math.random() * 4);
    g.gain.value = 0;
    for (let i = 0; i < n; i++) {
      const s = t + i * 0.13;
      o.frequency.setValueAtTime(base, s);
      o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), s + 0.07);
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(0.025, s + 0.02);
      g.gain.linearRampToValueAtTime(0, s + 0.1);
    }
    o.connect(g).connect(this.amb);
    o.start(t);
    o.stop(t + n * 0.13 + 0.1);
  }

  sfx(name: Sfx, vol = 1): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const out = c.createGain();
    out.gain.value = vol;
    out.connect(this.sfxBus);
    const env = (g: GainNode, a: number, d: number, peak = 1) => {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.001, t + a + d);
    };
    const osc = (type: OscillatorType, f0: number, f1: number, dur: number, peak = 0.5) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const g = c.createGain();
      env(g, 0.005, dur, peak);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    const burst = (type: BiquadFilterType, f: number, dur: number, peak = 0.6, q = 1) => {
      const s = this.noiseSrc(false);
      const fl = c.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      const g = c.createGain();
      env(g, 0.004, dur, peak);
      s.connect(fl).connect(g).connect(out);
      s.start(t, Math.random());
      s.stop(t + dur + 0.05);
    };
    switch (name) {
      case 'punch': osc('sine', 160, 50, 0.16, 0.9); burst('lowpass', 1200, 0.08, 0.7); break;
      case 'kick': osc('sine', 120, 40, 0.18, 0.8); burst('bandpass', 600, 0.06, 0.4); break;
      case 'push': burst('lowpass', 500, 0.2, 0.5); osc('sine', 90, 50, 0.2, 0.4); break;
      case 'lathi': burst('bandpass', 2400, 0.05, 0.9, 4); osc('triangle', 700, 300, 0.12, 0.4); break;
      case 'whoosh': burst('bandpass', 900, 0.18, 0.25, 2); break;
      case 'fall': osc('sine', 90, 35, 0.35, 0.9); burst('lowpass', 300, 0.3, 0.6); break;
      case 'bell': for (const f of [2093, 2637, 4186]) osc('sine', f, f * 0.995, 0.8, 0.12); osc('sine', 2093, 2090, 0.8, 0.12); break;
      case 'horn': { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 410; const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 520; const g = c.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.setValueAtTime(0, t + 0.35); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800; o.connect(f); o2.connect(f); f.connect(g).connect(out); o.start(t); o2.start(t); o.stop(t + 0.4); o2.stop(t + 0.4); break; }
      case 'siren': { const o = c.createOscillator(); o.type = 'sawtooth'; const g = c.createGain(); g.gain.value = 0.06; for (let i = 0; i < 4; i++) { o.frequency.setValueAtTime(700, t + i * 0.5); o.frequency.linearRampToValueAtTime(1200, t + i * 0.5 + 0.25); o.frequency.linearRampToValueAtTime(700, t + i * 0.5 + 0.5); } g.gain.setValueAtTime(0.06, t + 1.9); g.gain.linearRampToValueAtTime(0, t + 2); o.connect(g).connect(out); o.start(t); o.stop(t + 2.05); break; }
      case 'whistle': { const o = c.createOscillator(); o.frequency.value = 2900; const lf = c.createOscillator(); lf.frequency.value = 30; const lg = c.createGain(); lg.gain.value = 200; lf.connect(lg).connect(o.frequency); const g = c.createGain(); env(g, 0.01, 0.6, 0.15); o.connect(g).connect(out); o.start(t); lf.start(t); o.stop(t + 0.7); lf.stop(t + 0.7); break; }
      case 'click': osc('triangle', 1200, 900, 0.04, 0.15); break;
      case 'switch': osc('sine', 300, 1200, 0.25, 0.25); burst('highpass', 3000, 0.25, 0.1); break;
      case 'poster': burst('highpass', 2500, 0.25, 0.3); burst('bandpass', 800, 0.12, 0.2); break;
      case 'coin': osc('square', 988, 988, 0.08, 0.12); setTimeout(() => this.sfx('click', 0.6), 70); break;
      case 'splash': burst('lowpass', 1500, 0.35, 0.5); burst('highpass', 3000, 0.2, 0.2); break;
      case 'mud': burst('lowpass', 380, 0.16, 0.45, 2); osc('sine', 110, 60, 0.12, 0.25); break;
      case 'step': burst('lowpass', 700, 0.05, 0.12); break;
      case 'cheer': burst('bandpass', 1100, 1.6, 0.35, 0.6); burst('bandpass', 2200, 1.2, 0.2, 0.8); break;
      case 'boo': osc('sawtooth', 160, 120, 1, 0.08); burst('bandpass', 400, 0.9, 0.2); break;
      case 'thunder': { const s = this.noiseSrc(false); const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 180; const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.1); g.gain.exponentialRampToValueAtTime(0.001, t + 3); s.connect(fl).connect(g).connect(out); s.start(t); s.stop(t + 3); break; }
      case 'goal': this.sfx('whistle'); this.sfx('cheer'); break;
      case 'note': osc('sine', 660, 660, 0.3, 0.15); setTimeout(() => this.sfx('click'), 120); break;
      case 'success': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.25, 0.12), i * 90)); break;
      case 'fail': [392, 330, 262].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 0.12, 'sawtooth'), i * 140)); break;
      case 'cast': burst('bandpass', 1500, 0.3, 0.2, 2); setTimeout(() => this.sfx('splash', 0.4), 350); break;
      case 'bite': osc('sine', 400, 900, 0.1, 0.2); break;
    }
  }

  tone(f: number, dur: number, vol: number, type: OscillatorType = 'triangle', dest?: AudioNode, when = 0): void {
    const c = this.ctx;
    if (!c) return;
    const t = when || c.currentTime;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dest ?? this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private async clip(id: string): Promise<AudioBuffer | null> {
    if (!this.ctx || !this.hasVoice(id)) return null;
    const have = this.clips.get(id);
    if (have) return have;
    try {
      const r = await fetch(`${BASE}voices/${id}.mp3`);
      const buf = await this.ctx.decodeAudioData(await r.arrayBuffer());
      this.clips.set(id, buf);
      return buf;
    } catch {
      return null;
    }
  }

  preload(ids: string[]): void {
    ids.forEach((id) => void this.clip(id));
  }

  /** Play a voice clip; resolves when done. `radio` adds loudspeaker colouring for miking. */
  async voice(id: string | undefined, opts: { radio?: boolean; interrupt?: boolean; vol?: number } = {}): Promise<number> {
    if (!id || !this.ctx) return 0;
    const buf = await this.clip(id);
    if (!buf) return 0;
    if (opts.interrupt !== false) this.stopVoice();
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = buf;
    let node: AudioNode = s;
    if (opts.radio) {
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 450;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      const sh = c.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i / 128) - 1;
        curve[i] = Math.tanh(x * 2.6);
      }
      sh.curve = curve;
      const dl = c.createDelay();
      dl.delayTime.value = 0.18;
      const fb = c.createGain();
      fb.gain.value = 0.28;
      node.connect(hp).connect(lp).connect(sh);
      sh.connect(dl).connect(fb).connect(dl);
      const mix = c.createGain();
      sh.connect(mix);
      fb.connect(mix);
      node = mix;
    }
    const g = c.createGain();
    g.gain.value = opts.vol ?? 1;
    node.connect(g).connect(this.voiceBus);
    s.start();
    if (opts.interrupt !== false) this.voiceSrc = s;
    return buf.duration;
  }

  stopVoice(): void {
    try {
      this.voiceSrc?.stop();
    } catch {
      /* already stopped */
    }
    this.voiceSrc = null;
  }

  setMusic(m: MusicMode): void {
    if (this.mode === m) return;
    this.mode = m;
    this.beat = 0;
    if (this.ctx) this.nextT = this.ctx.currentTime + 0.1;
    this.chantIdx = 0;
  }

  get musicMode(): MusicMode {
    return this.mode;
  }

  // ───────── procedural folk music ─────────
  private schedule(): void {
    const c = this.ctx;
    if (!c || !this.mode) return;
    const bpm = this.mode === 'tension' ? 150 : this.mode === 'song' ? 118 : this.mode === 'miking' ? 100 : this.mode === 'title' ? 88 : 80;
    const step = 60 / bpm / 2; // eighth notes
    while (this.nextT < c.currentTime + 0.25) {
      this.playStep(this.beat, this.nextT, step);
      this.nextT += step;
      this.beat++;
    }
  }

  private dhol(t: number, low: boolean, vol: number): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(low ? 95 : 210, t);
    o.frequency.exponentialRampToValueAtTime(low ? 45 : 140, t + (low ? 0.25 : 0.08));
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (low ? 0.35 : 0.12));
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + 0.4);
    if (!low) {
      const s = this.noiseSrc(false);
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2500;
      const ng = c.createGain();
      ng.gain.setValueAtTime(vol * 0.4, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      s.connect(f).connect(ng).connect(this.music);
      s.start(t, Math.random());
      s.stop(t + 0.06);
    }
  }

  private flute(f: number, t: number, dur: number, vol: number): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const vib = c.createOscillator();
    vib.frequency.value = 5.5;
    const vg = c.createGain();
    vg.gain.value = f * 0.012;
    vib.connect(vg).connect(o.frequency);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.06);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(this.music);
    o.start(t);
    vib.start(t);
    o.stop(t + dur + 0.05);
    vib.stop(t + dur + 0.05);
  }

  private harmonium(root: number, t: number, dur: number, vol: number): void {
    const c = this.ctx!;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1400;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.1);
    g.gain.setValueAtTime(vol, t + dur - 0.1);
    g.gain.linearRampToValueAtTime(0, t + dur);
    f.connect(g).connect(this.music);
    for (const r of [1, 1.25, 1.5, 2]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = root * r * (1 + (Math.random() - 0.5) * 0.004);
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  private playStep(b: number, t: number, step: number): void {
    const D = 293.66;
    const scale = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2];
    const mel = [0, 2, 3, 4, 3, 2, 1, 0, 2, 4, 5, 4, 3, 2, 3, 0];
    const m = this.mode;
    const bar = Math.floor(b / 8);
    if (m === 'tension') {
      this.dhol(t, b % 4 === 0 || b % 8 === 3, 0.5);
      if (b % 2 === 1) this.dhol(t, false, 0.25);
      if (b % 16 === 0) this.harmonium(D / 2 * (bar % 2 ? 1.06 : 1), t, step * 16, 0.035);
      return;
    }
    if (m === 'explore' || m === 'title') {
      if (b % 8 === 0) this.dhol(t, true, 0.25);
      if (b % 8 === 5) this.dhol(t, false, 0.15);
      if (b % 32 === 0) this.harmonium(D / 2, t, step * 32, 0.02);
      if (b % 2 === 0 && (m === 'title' || bar % 4 < 2)) {
        const n = mel[(b / 2) % mel.length];
        this.flute(D * 2 * scale[n], t, step * 1.9, 0.05);
      }
      return;
    }
    if (m === 'song' || m === 'miking') {
      // dhol: dha . na dha | dha na . na
      const pat = [1, 0, 2, 1, 1, 2, 0, 2];
      const p = pat[b % 8];
      if (p) this.dhol(t, p === 1, p === 1 ? 0.45 : 0.3);
      if (b % 8 === 0) this.harmonium(D / 2 * (bar % 4 === 3 ? 4 / 3 : 1), t, step * 8, 0.04);
      if (m === 'song') {
        const n = mel[b % mel.length];
        if (b % 2 === 0) this.flute(D * 2 * scale[n], t, step * 1.5, 0.035);
        // chant clip every 4 bars
        if (b % 32 === 0) {
          const id = `song_${(this.chantIdx++ % 4) + 1}`;
          const delay = Math.max(0, (t - this.ctx!.currentTime) * 1000);
          setTimeout(() => void this.voice(id, { interrupt: false, vol: 0.9 }), delay);
        }
      } else if (b % 48 === 0) {
        const id = `mike_${(this.chantIdx++ % 4) + 1}`;
        const delay = Math.max(0, (t - this.ctx!.currentTime) * 1000);
        setTimeout(() => void this.voice(id, { radio: true, interrupt: false, vol: 1 }), delay);
      }
    }
  }
}

export const audio = new Audio();
