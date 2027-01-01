// Game orchestrator: renderer, loop, player control, vehicles, combat, story API, menus.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { Input } from '../core/input';
import { getLang, setLang, tr, num, taka } from '../core/i18n';
import { loadGame, saveGame, hasSave, loadSettings, saveSettings, type Settings } from '../core/save';
import { World, QUALITY, type QualityProfile } from '../world/world';
import { setTextureAnisotropy, setTextureRes, warmTextures } from '../world/textures';
import { isAdaptive, isQualityName, newScaler, pickInitialQuality, scalerStep, type QualityName, type ScalerState } from './quality';
import { GradeShader, LensShader, ShaftShader } from './post';
import { ContactShadows } from './contactShadow';
import type { Environment } from '../world/sky';
import { buildHeightCache, groundAt, waterSurface } from '../world/height';
import { Population } from './npcs';
import { Particles } from './particles';
import { CameraRig } from './camera';
import { Director, type StoryAPI, type VehicleKind, type MinigameResult } from './director';
import { applyEffects, newGame, unlock, type CharId, type GameState, type EndingId } from './state';
import { UI, NAMES, type MapMarker } from '../ui/hud';
import * as Menus from '../ui/menus';
import { audio } from '../audio/audio';
import { Actor } from '../entities/actor';
import { Vehicle, type VehicleType } from '../entities/vehicle';
import { NOTES, KISSA } from '../data/notes';
import { GREET } from '../data/cast';
import { indexVoices } from '../data/story';
import type { Chapter, Dialog, Line, MinigameId, Objective, Setup, Speaker } from '../data/types';
import { LOC, WARD_HUBS, distToRoad, inRiver, riverX, villageAt, wardOf, type GreetKind, type V2 } from '../data/map';
import * as MG from './minigames';
import { stepStamina } from './stamina';
import { renderPortraits } from '../ui/portraits';
import { icon } from '../ui/icons';
import { fullscreenLandscape, toggleFullscreen } from '../ui/pwa';
import { BRAND } from '../data/brand';

const L = (bn: string, en: string) => (getLang() === 'bn' ? bn : en);

interface Beacon { group: THREE.Group; pos: V2 }

export class Game implements StoryAPI, MG.Host {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  cam: CameraRig;
  composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private grade: ShaderPass | null = null;
  private shafts: ShaderPass | null = null;
  private lens: ShaderPass | null = null;
  /** water streaming off the lens after a splash, 0..1 */
  lensWet = 0;
  private contact: ContactShadows | null = null;
  /** which anti-aliasing is active: msaa4, msaa2, fxaa, smaa or none */
  aaMode = 'none';
  private urlQuality: QualityName | null = null;
  private detected: QualityName = 'medium';
  private adaptive = true;
  private scaler: ScalerState = newScaler('medium');
  private maxTex = 4096;
  input: Input;
  ui: UI;
  audio = audio;
  world!: World;
  pop!: Population;
  fx!: Particles;
  director!: Director;
  state: GameState = newGame();
  settings: Settings;
  quality: QualityProfile;
  private clock = new THREE.Clock();
  private time = 0;
  private frameResolvers: Array<(dt: number) => void> = [];
  private hitstopT = 0;
  private controls = true;
  private busy = 0; // modal depth: freeze world clock and player input
  private beacons: Beacon[] = [];
  private beaconPool: THREE.Group[] = [];
  private checkpointRing: THREE.Mesh;
  private markerList: V2[] = [];
  private storyNpcIds = new Set<string>();
  private playerVehicle: Vehicle | null = null;
  private mud = 0;
  private flood = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;
  fps = 60;
  private dprScale = 1;
  private saveT = 0;
  private heatT = 0;
  private chasing = false;
  private freeChase = false;
  private stuckPresses = 0;
  private lastFwd = 0;
  private prompted: string | null = null;
  private storyPrompt: string | null = null;
  private interactBuffered = false;
  private stepT = 0;
  private debug = new URLSearchParams(location.search).has('debug');
  /** Test-only time multiplier (?debug&speed=4) so software-GL CI can run timed mini-games quickly. */
  private timeScale = this.debug ? Math.min(8, Math.max(1, +(new URLSearchParams(location.search).get('speed') ?? 1))) : 1;
  started = false;
  musicKind: 'miking' | 'song' | 'tension' | null = null;
  endingId: EndingId | null = null;
  private reactT = 5;
  private helpPending = false;
  /** phone (not tablet): lower pixel-ratio caps, see resize() */
  private phone = false;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.settings = loadSettings();
    setLang(this.settings.lang);
    const ua = navigator.userAgent;
    const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(ua);
    const tablet = /iPad|Tablet/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
    this.phone = mobile && !tablet;
    const qParam = new URLSearchParams(location.search).get('quality');
    this.urlQuality = isQualityName(qParam) ? qParam : null;
    // MSAA lives on the composer target, so the canvas itself needs no antialias.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.maxTex = this.renderer.capabilities.maxTextureSize;
    const qName = pickInitialQuality({
      isMobile: mobile && !tablet,
      isTablet: tablet,
      dpr: devicePixelRatio,
      cores: navigator.hardwareConcurrency,
      deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
      gpuRenderer: this.gpuName(),
      maxTextureSize: this.maxTex,
      urlOverride: this.urlQuality,
      setting: this.settings.quality,
    });
    // what Auto would choose, ignoring any override (used when the player switches back to Auto)
    this.detected = this.urlQuality || isQualityName(this.settings.quality)
      ? pickInitialQuality({ isMobile: mobile && !tablet, isTablet: tablet, dpr: devicePixelRatio, cores: navigator.hardwareConcurrency, deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory, gpuRenderer: this.gpuName(), maxTextureSize: this.maxTex })
      : qName;
    this.quality = this.profile(qName);
    this.adaptive = isAdaptive(this.urlQuality, this.settings.quality);
    this.scaler = newScaler(qName, this.detected);
    setTextureRes(Math.min(this.quality.textureRes, this.maxTex >= 4096 ? 4 : 2));
    setTextureAnisotropy(Math.min(this.quality.anisotropy, this.renderer.capabilities.getMaxAnisotropy()));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.quality.name === 'low' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = false;
    this.cam = new CameraRig(innerWidth / innerHeight);
    this.cam.calm = this.settings.calmCamera;
    this.input = new Input(canvas);
    this.input.sensitivity = this.settings.sensitivity;
    this.input.invertY = this.settings.invertY;
    setHaptics(this.settings.haptics);
    this.ui = new UI(uiRoot, this.input);
    this.checkpointRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.5, 0.18, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.8 }),
    );
    this.checkpointRing.visible = false;
    this.scene.add(this.checkpointRing);
    this.watchViewport();
    this.applyAudioSettings();
  }

  private applyAudioSettings(): void {
    audio.vol.master = this.settings.master;
    audio.vol.music = this.settings.music;
    audio.vol.voice = this.settings.voice;
    audio.applyVolumes();
  }

  private setupPost(): void {
    const r = this.renderer;
    const q = this.quality;
    this.composer?.dispose();
    const px = r.getDrawingBufferSize(new THREE.Vector2());
    // Multisampled half-float target: the scene is resolved (MSAA) before bloom, grade and tone mapping.
    const samples = Math.min(q.msaaSamples, r.capabilities.maxSamples);
    const target = new THREE.WebGLRenderTarget(Math.max(1, px.x), Math.max(1, px.y), { type: THREE.HalfFloatType, samples });
    this.composer = new EffectComposer(r, target);
    this.composer.addPass(new RenderPass(this.scene, this.cam.cam));
    this.bloom = null;
    if (q.bloom) {
      this.bloom = new UnrealBloomPass(px.clone(), q.bloomStrength * 0.3, q.bloomRadius, 0.92);
      this.composer.addPass(this.bloom);
    }
    this.shafts = null;
    if (q.sunShafts) {
      this.shafts = new ShaderPass(ShaftShader);
      this.shafts.enabled = false;
      this.composer.addPass(this.shafts);
    }
    // 5D lens: rain beads and splash sheets (medium and high)
    this.lens = null;
    if (q.name !== 'low') {
      this.lens = new ShaderPass(LensShader);
      this.composer.addPass(this.lens);
    }
    this.grade = new ShaderPass(GradeShader);
    this.grade.uniforms.uVig.value = 0.3 * q.vignette;
    this.grade.uniforms.uSplit.value = 0.6 * q.grade;
    this.grade.uniforms.uContrast.value = 1 + 0.06 * q.grade;
    this.grade.uniforms.uGrain.value = 0.012 * (0.5 + 0.5 * q.grade);
    this.composer.addPass(this.grade);
    // Shader AA fallback where MSAA is off (Low) or unsupported; runs on linear HDR just before OutputPass.
    if (samples > 0) this.aaMode = `msaa${samples}`;
    else if (q.msaaSamples > 0) {
      this.composer.addPass(new SMAAPass());
      this.aaMode = 'smaa';
    } else {
      this.composer.addPass(new FXAAPass());
      this.aaMode = 'fxaa';
    }
    this.composer.addPass(new OutputPass());
  }

  resize(): void {
    const w = innerWidth;
    const h = innerHeight;
    const dpr = Math.max(0.5, Math.min(devicePixelRatio, this.quality.pixelRatio) * this.dprScale);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    // composer and bloom follow the drawing buffer (composer.setSize passes w*dpr to every pass)
    this.composer?.setPixelRatio(dpr);
    this.composer?.setSize(w, h);
    this.cam.cam.aspect = w / h;
    this.cam.baseFov = w < h ? 72 : 62;
    this.cam.cam.updateProjectionMatrix();
    this.ui?.resizeCanvases();
  }

  /** Re-applies the pixel ratio when the viewport, orientation or device pixel ratio changes. */
  private watchViewport(): void {
    const on = () => this.resize();
    addEventListener('resize', on);
    addEventListener('orientationchange', () => setTimeout(on, 150));
    window.visualViewport?.addEventListener('resize', on);
    const watchDpr = () => {
      matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => { on(); watchDpr(); }, { once: true });
    };
    watchDpr();
  }

  async boot(): Promise<void> {
    const load = Menus.loadingScreen(this.ui);
    const step = async (f: number, label: string) => {
      load.set(f, label);
      await new Promise((r) => setTimeout(r, 16));
    };
    await step(0.05, L('ফন্ট লোড হচ্ছে…', 'Loading fonts…'));
    try {
      await Promise.race([document.fonts.load('700 32px "Hind Siliguri"'), new Promise((r) => setTimeout(r, 2500))]);
      await document.fonts.load('500 20px "Hind Siliguri"');
    } catch {
      /* fallback fonts are fine */
    }
    await step(0.15, L('মাটি সমান করা হচ্ছে…', 'Shaping the land…'));
    buildHeightCache();
    await step(0.25, L('মাটি, টিন আর ইটের নকশা আঁকা হচ্ছে…', 'Painting ground, tin and brick…'));
    warmTextures();
    await step(0.35, L('গ্রাম বানানো হচ্ছে… নদী, সেতু, হাট-বাজার', 'Building the village… river, bridge, hat-bazar'));
    this.world = new World(this.scene, this.quality, this.maxTex);
    this.world.attachRenderer(this.renderer);
    this.contact = new ContactShadows(this.scene);
    this.contact.setEnabled(this.quality.contactShadows);
    await step(0.65, L('গ্রামবাসীরা ঘুম থেকে উঠছে…', 'Villagers are waking up…'));
    this.fx = new Particles(this.scene);
    this.pop = new Population(this.scene, this.world, {
      onHit: (a, v, ko, k) => this.onHit(a, v, ko, k),
      player: () => this.player(),
      mud: (x, z) => this.mudAt(x, z),
    }, this.quality.crowd);
    this.pop.detail = this.quality.drawScale;
    this.parkVehicles();
    await step(0.8, L('চরিত্রদের ছবি তোলা হচ্ছে…', 'Taking character portraits…'));
    this.ui.portraits = renderPortraits(this.renderer);
    await step(0.9, L('কণ্ঠ প্রস্তুত হচ্ছে…', 'Preparing voices…'));
    await audio.loadManifest();
    indexVoices();
    this.director = new Director(this);
    this.cam.blocked = (x, y, z) => y < groundAt(x, z) + 6.5 && this.world.col.insideBox(x, z);
    this.setupPost();
    this.resize();
    this.world.env.onThunder = () => {
      const delay = 300 + Math.random() * 1200;
      setTimeout(() => {
        audio.sfx('thunder');
        haptic([30, 50, 60]);
        this.cam.shake(0.12);
      }, delay);
    };
    this.world.setSeason('hemonto', 0);
    this.ui.onIcon = (id) => {
      if (id === 'pause') this.input.press('pause');
      if (id === 'meme') this.input.press('meme');
      if (id === 'switch') this.input.press('switch');
      if (id === 'map') this.input.press('map');
      if (id === 'fullscreen') toggleFullscreen();
    };
    if (this.input.isTouch) this.ui.buildTouch((a) => this.input.press(a));
    this.ui.setHud(false);
    await step(0.96, L('ছবি আর আলো প্রস্তুত হচ্ছে…', 'Preparing light and colour…'));
    await this.warmUp();
    load.done();
    this.exposeDebug();
    this.renderer.setAnimationLoop(() => this.loop());
    void this.title();
  }

  /**
   * Compiles every shader and uploads every texture during the loading screen. Without this, three.js
   * compiles a program the first time an object comes into view, which shows as a freeze of
   * 50–500 ms on phones each time you walk somewhere new.
   */
  private async warmUp(): Promise<void> {
    const r = this.renderer;
    const keys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap'] as const;
    const texs = new Set<THREE.Texture>();
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      for (const mm of Array.isArray(m) ? m : [m]) {
        for (const k of keys) {
          const t = (mm as unknown as Record<string, unknown>)[k];
          if (t instanceof THREE.Texture) texs.add(t);
        }
      }
    });
    texs.forEach((t) => r.initTexture(t));
    // hidden story props (concrete bridge, paved roads, new roof) share materials, but show them for the compile anyway
    const hidden: THREE.Object3D[] = [];
    this.world.root.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    try {
      await r.compileAsync(this.scene, this.cam.cam);
    } catch {
      r.compile(this.scene, this.cam.cam);
    }
    hidden.forEach((o) => (o.visible = false));
    // one real frame builds the shadow-depth and post-processing programs
    if (this.composer) this.composer.render();
    else r.render(this.scene, this.cam.cam);
  }

  private parkVehicles(): void {
    const sp = LOC.rickshawStand;
    this.pop.park('rickshaw', sp[0] - 3, sp[1] + 1, Math.PI / 2);
    this.pop.park('rickshaw', sp[0] + 1, sp[1] + 1, Math.PI / 2);
    this.pop.park('rickshaw', sp[0] + 5, sp[1] + 1, Math.PI / 2);
    this.pop.park('cng', sp[0] + 9, sp[1] + 4, Math.PI / 2);
    this.pop.park('cng', LOC.bazar[0] - 16, LOC.bazar[1] - 4, 0);
    this.pop.park('cycle', LOC.chaDokan[0] - 6, LOC.chaDokan[1] - 6, 0.4);
    this.pop.park('cycle', LOC.rahimHouse[0] + 4, LOC.rahimHouse[1] - 2, 1.2);
    this.pop.park('cycle', LOC.upOffice[0] + 10, LOC.upOffice[1] + 12, 0);
    this.pop.park('rickshaw', LOC.rahimHouse[0] + 10, LOC.rahimHouse[1] - 6, 0.3);
    this.pop.park('cycle', LOC.school[0] + 22, LOC.school[1] + 14, 0);
    this.pop.park('cng', 100, 10, Math.PI / 2);
    WARD_HUBS.forEach((h, i) => {
      if (i % 2 === 0) this.pop.park('cycle', h[0] + 6, h[1] + 12, i);
    });
    // motorbikes: Rahim's at home, one at the UP office, one at the bazar
    this.pop.park('bike', LOC.rahimHouse[0] + 7, LOC.rahimHouse[1] + 2, 2.2);
    this.pop.park('bike', LOC.upOffice[0] + 14, LOC.upOffice[1] + 10, 0.2);
    this.pop.park('bike', LOC.bazar[0] - 12, LOC.bazar[1] + 2, 1.4);
    // nouka at the ghat (board from the bank) and one at the far bank downstream
    this.pop.park('nouka', 63, 19, 0.3);
    this.pop.park('nouka', riverX(150) - 5, 150, Math.PI);
  }

  // ───────── title / flow ─────────
  private async title(): Promise<void> {
    this.started = false;
    this.ui.setHud(false);
    this.cam.orbit(new THREE.Vector3(10, 4, 10));
    this.world.env.hour = 17.2;
    this.state.timeOfDay = 17.2;
    const unlockAudio = () => {
      audio.unlock();
      audio.setMusic('title');
    };
    addEventListener('pointerdown', unlockAudio, { once: true });
    addEventListener('keydown', unlockAudio, { once: true });
    for (;;) {
      const c = await Menus.titleScreen(this.ui, hasSave(), () => {
        Menus.toggleLang();
        this.settings.lang = getLang();
        saveSettings(this.settings);
      });
      audio.unlock();
      if (c === 'settings') {
        await Menus.settingsMenu(this.ui, this.settings, (s) => this.applySettings(s), () => this.effectiveQuality());
        continue;
      }
      if (c === 'chapters') {
        const save = loadGame();
        const n = await Menus.chapterSelect(this.ui, Math.min(7, save?.state.chapter ?? 1));
        if (!n) continue;
        this.startGame(save, n);
        return;
      }
      this.startGame(c === 'continue' ? loadGame() : null);
      return;
    }
  }

  private startGame(save: ReturnType<typeof loadGame>, chapter?: number): void {
    // phones: go fullscreen and lock landscape on the tap that starts the game
    if (this.input.isTouch && !this.debug) void fullscreenLandscape();
    this.started = true;
    this.ui.setHud(true);
    this.cam.release();
    audio.setMusic('explore');
    if (save) {
      this.state = save.state;
      this.state.lang = getLang();
      this.restoreWorld();
      const p = this.player();
      p.place(save.pos.x, save.pos.z, save.pos.yaw);
    } else {
      this.state = newGame(getLang());
      this.restoreWorld();
    }
    for (const c of this.pop.cast.values()) c.root.visible = true;
    this.ui.updateMeters(this.state);
    if (chapter) void this.director.jumpTo(chapter);
    else void this.director.begin(!save);
    this.helpPending = !save && !chapter && !localStorage.getItem('village-gta-help');
  }

  private restoreWorld(): void {
    const s = this.state;
    this.world.setSeason(s.season, s.season === 'borsha' ? 1 : 0);
    for (const w of s.postersPlaced) this.world.showPoster(w);
    if (s.budget) for (const p of ['road', 'roadCheap', 'bridge', 'tubewell', 'school']) {
      if (s.built.includes(p)) this.world.build(p);
    }
    for (const l of this.world.lanterns) {
      l.collected = s.collected.includes(l.id);
      l.mesh.visible = !l.collected;
    }
    this.world.env.rainTarget = s.rain;
    this.world.env.rain = s.rain;
  }

  private applySettings(s: Settings): void {
    const langChanged = s.lang !== getLang();
    if (langChanged) {
      setLang(s.lang);
      this.ui.refreshLabels();
      this.ui.updateMeters(this.state);
      if (this.director?.objective && this.director.chapter) this.objectiveChanged(this.director.objective, this.director.chapter);
    }
    this.input.sensitivity = s.sensitivity;
    this.input.invertY = s.invertY;
    setHaptics(s.haptics);
    this.cam.calm = s.calmCamera;
    // ?quality= pins the level for the whole session; otherwise the menu choice applies.
    if (!this.urlQuality) {
      this.adaptive = s.quality === 'auto';
      const q = s.quality === 'auto' ? this.detected : s.quality;
      this.scaler = newScaler(q, this.detected);
      this.dprScale = 1;
      if (q !== this.quality.name) this.applyQuality(q);
      else this.resize();
    }
    this.applyAudioSettings();
    saveSettings(s);
  }

  // ───────── helpers ─────────
  player(): Actor {
    return this.pop.cast.get(this.state.active)!;
  }

  frame(): Promise<number> {
    return new Promise((r) => this.frameResolvers.push(r));
  }

  setControls(on: boolean): void {
    this.controls = on;
  }

  hitstop(s: number): void {
    this.hitstopT = Math.max(this.hitstopT, s);
  }

  mudAt(x: number, z: number): number {
    if (this.mud <= 0.01) return 0;
    if (this.state.built.includes('road') && distToRoad(x, z) < 3.2 && (x < 44 || Math.abs(x - 2) < 4)) return 0;
    const road = distToRoad(x, z);
    const dirt = road < 3.5 ? 1 : 0.55;
    return this.mud * dirt;
  }

  // ───────── main loop ─────────
  private lastNow = performance.now();
  private loop(): void {
    this.input.nextFrame();
    const raw = this.clock.getDelta();
    let dt = Math.min(0.05, raw) * this.timeScale;
    const now = performance.now();
    this.fpsAcc += (now - this.lastNow) / 1000;
    this.lastNow = now;
    this.fpsFrames++;
    if (this.fpsAcc > 1) {
      this.fps = this.fpsFrames / this.fpsAcc;
      this.fpsAcc = 0;
      this.fpsFrames = 0;
      this.adapt();
      if (this.debug) this.ui.fpsEl.textContent = `${this.fps.toFixed(0)} fps · ${this.renderer.info.render.calls} calls · ${(this.renderer.info.render.triangles / 1000).toFixed(0)}k tris · ${this.quality.name} · dpr ${this.renderer.getPixelRatio().toFixed(2)}`;
    }
    if (this.hitstopT > 0) {
      this.hitstopT -= dt;
      dt *= 0.05;
    }
    this.time += dt;
    if (this.started) this.update(dt);
    else this.idleUpdate(dt);
    const resolvers = this.frameResolvers;
    this.frameResolvers = [];
    resolvers.forEach((r) => r(dt));
    this.render();
  }

  private idleUpdate(dt: number): void {
    this.state.timeOfDay = (this.state.timeOfDay + dt * 0.05) % 24;
    this.world.env.hour = this.state.timeOfDay;
    this.cam.update(dt, new THREE.Vector3(), 0, 0, false, false);
    this.world.update(dt, this.time, new THREE.Vector3(10, 0, 10), this.cam.cam.position, 0);
    this.pop.update(dt, this.time, this.player(), this.cam.cam.position);
    this.fx.update(dt);
  }

  private adapt(): void {
    // An explicit ?quality= or a non-Auto setting pins the level: no resolution or preset changes.
    if (!this.adaptive || document.hidden) return;
    const r = scalerStep(this.scaler, this.fps);
    this.scaler = r.state;
    if (r.action === 'dprDown' || r.action === 'dprUp') {
      this.dprScale = r.state.dprScale;
      this.resize();
    } else if (r.action === 'qualityDown' || r.action === 'qualityUp') {
      this.dprScale = r.state.dprScale;
      this.applyQuality(r.state.level);
    }
  }

  /** Effective preset name, shown in the settings menu as "Auto (High)". */
  effectiveQuality(): QualityName {
    return this.quality.name;
  }

  private gpuName(): string {
    try {
      const gl = this.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    } catch {
      return '';
    }
  }

  /**
   * The preset, tuned for phones: their screens are small with dense pixels, so past about 1.25x the
   * extra pixels cost frame time without being visible, and a coarser terrain mesh looks the same.
   */
  private profile(name: QualityName): QualityProfile {
    const q = QUALITY[name];
    if (!this.phone) return q;
    return { ...q, pixelRatio: Math.min(q.pixelRatio, name === 'high' ? 1.5 : name === 'medium' ? 1.25 : 1), terrainSegs: Math.min(q.terrainSegs, 180) };
  }

  /** Switches preset at runtime: shadows, post chain (MSAA, bloom, shafts), contact shadows and resolution. */
  private applyQuality(name: QualityName): void {
    this.quality = this.profile(name);
    this.renderer.shadowMap.type = name === 'low' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.world.env.setProfile(this.quality, this.maxTex);
    this.world.trees.cullRange = this.quality.treeRange;
    this.pop.detail = this.quality.drawScale;
    this.world.trees.cull(this.cam.cam.position.x, this.cam.cam.position.z, 0, 1, true);
    this.contact?.setEnabled(this.quality.contactShadows);
    this.setupPost();
    this.resize();
  }

  private render(): void {
    const env = this.world?.env;
    if (env) this.renderer.toneMappingExposure = env.exposure * (1 - env.rain * 0.12);
    if (this.grade) {
      this.grade.uniforms.uTime.value = this.time;
      const h = this.state.timeOfDay;
      const golden = Math.max(0, 1 - Math.abs(h - 17.3) / 1.4) + Math.max(0, 1 - Math.abs(h - 6.6) / 1.1);
      this.grade.uniforms.uWarm.value = 0.015 + golden * 0.05 - (env?.rain ?? 0) * 0.02;
      this.grade.uniforms.uSat.value = 1.08 - (env?.rain ?? 0) * 0.15;
    }
    if (this.bloom && env) this.bloom.strength = this.quality.bloomStrength * (0.28 + env.night * 0.5);
    if (this.shafts && env) this.updateShafts(env);
    if (this.lens && env) {
      const u = this.lens.uniforms;
      u.uTime.value = this.time;
      // drops only land while the camera is out in the rain and not looking down from a cutscene crane
      u.uRain.value = this.started ? env.rain * (this.cam.mode === 'follow' ? 1 : 0.6) : 0;
      u.uWet.value = this.lensWet;
      u.uAspect.value = innerWidth / Math.max(1, innerHeight);
      this.lens.enabled = (u.uRain.value as number) > 0.02 || this.lensWet > 0.01;
    }
    this.renderer.info.reset();
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.cam.cam);
  }

  private updateShafts(env: Environment): void {
    const sp = this.shafts!;
    const cam = this.cam.cam;
    const v = this.tmpV.copy(env.sunDir).multiplyScalar(500).add(cam.position);
    v.project(cam);
    // behind the camera (z > 1) or sun below the horizon: shafts off
    const k = env.night > 0.6 || env.sunDir.y < 0 ? 0 : env.sunFacing * (1 - env.rain);
    const on = v.z < 1 && k > 0.02;
    sp.enabled = on;
    if (!on) return;
    const u = sp.uniforms as Record<string, { value: unknown }>;
    (u.uSun.value as number[])[0] = v.x * 0.5 + 0.5;
    (u.uSun.value as number[])[1] = v.y * 0.5 + 0.5;
    u.uIntensity.value = k * 0.9;
    const c = env.uniforms.uSunCol.value as THREE.Color;
    (u.uTint.value as number[])[0] = 0.6 + c.r * 0.4;
    (u.uTint.value as number[])[1] = 0.6 + c.g * 0.3;
    (u.uTint.value as number[])[2] = 0.5 + c.b * 0.2;
  }
  private tmpV = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();

  private update(dt: number): void {
    const s = this.state;
    const inp = this.input;
    if (this.busy === 0) {
      s.playSeconds += dt;
      s.timeOfDay += dt / 60;
      if (s.timeOfDay >= 24) {
        s.timeOfDay -= 24;
        s.day++;
      }
    }
    const env = this.world.env;
    env.hour = s.timeOfDay;
    // mud builds up in the monsoon and after rain
    const mudTarget = Math.max(s.season === 'borsha' ? 0.85 : 0, env.rain * 0.9, this.flood > 0.2 ? 1 : 0);
    this.mud += (mudTarget - this.mud) * Math.min(1, dt * 0.15);
    this.world.setMud(this.mud);

    // first-time controls card, shown once the first free-movement objective is live
    if (this.helpPending && this.busy === 0 && this.director.phase === 'active' && this.director.objective?.id === 'c1_sumon') {
      this.helpPending = false;
      localStorage.setItem('village-gta-help', '1');
      void this.modalWrap(() => Menus.helpPanel(this.ui, this.input.isTouch));
    }
    // global actions
    if (inp.consume('pause') && this.busy === 0) void this.openPause();
    if (inp.consume('meme') && this.busy === 0) void this.modalWrap(() => Menus.memeBoard(this.ui, audio));
    if (inp.consume('map') && this.busy === 0) void this.openMap();
    if (inp.consume('switch') && this.busy === 0 && this.controls && !this.playerVehicle) void this.openWheel();

    const p = this.player();
    this.controlPlayer(dt, p);
    this.director.update(dt);
    this.freeRoam(dt, p);

    // police heat
    this.heatT += dt;
    if (this.heatT > 25 && s.heat > 0 && !this.chasing) {
      this.heatT = 0;
      s.heat--;
      this.ui.updateMeters(s);
    }
    if (this.chasing && this.freeChase) this.tickFreeChase();

    this.pop.update(dt, this.time, p, this.cam.cam.position);
    // player render (pop.update skips the player for stepping but renders all)
    const v = this.playerVehicle;
    const camTarget = v ? new THREE.Vector3(v.x, v.y, v.z) : new THREE.Vector3(p.x, p.y, p.z);
    const look = inp.takeLook();
    this.cam.addLook(look.x, look.y);
    this.cam.update(dt, camTarget, v ? v.yaw : p.yaw, v ? Math.abs(v.speed) : p.speed, !!v, p.speed > 4);
    this.world.update(dt, this.time, camTarget, this.cam.cam.position, this.flood, this.cam.cam.getWorldDirection(this.tmpDir));
    this.contact?.update(this.pop, this.cam.cam.position, (1 - this.world.env.night * 0.6) * (1 - this.world.env.rain * 0.4));
    this.fx.update(dt);
    this.lensWet = Math.max(0, this.lensWet - dt * 0.45);
    this.updateBeacons(dt);
    this.ambientFx(dt, p);

    // HUD
    this.ui.tick(dt);
    this.ui.clock(s.timeOfDay, s.day, s.season);
    const vil = villageAt(camTarget.x, camTarget.z);
    if (Math.hypot(vil.at[0] - camTarget.x, vil.at[1] - camTarget.z) < 42) this.ui.place(vil.id, L(vil.bn, vil.en), vil.ward);
    const markers: MapMarker[] = this.markerList.map((m) => ({ x: m[0], z: m[1], color: '#ffb703' }));
    if (s.chapter >= 2) for (const id of Object.keys(MG.SIDE_SPOTS) as MG.SideId[]) markers.push({ x: MG.SIDE_SPOTS[id][0], z: MG.SIDE_SPOTS[id][1], color: '#48cae4', size: 5 });
    this.ui.minimap(camTarget.x, camTarget.z, this.cam.yaw - Math.PI, markers, this.pop.dots());
    if (this.markerList.length) {
      const near = this.markerList.reduce((a, m) => Math.min(a, Math.hypot(m[0] - camTarget.x, m[1] - camTarget.z)), 1e9);
      this.ui.distance(Math.round(near));
    } else this.ui.distance(null);
    const inFight = this.pop.fighters.some((f) => f.alive && f.team === 'kalu') || this.chasing;
    this.ui.hp(inFight ? tr(NAMES[s.active]) : null, p.hp / p.maxHp);

    const roadNoise = this.pop.traffic.reduce((a, t) => Math.max(a, t.type === 'cng' && Math.hypot(t.x - p.x, t.z - p.z) < 25 ? 0.4 : 0), 0);
    audio.ambience({
      night: env.night,
      rain: env.rain,
      river: Math.max(0, 1 - Math.abs(p.x - 62) / 50),
      crowd: Math.max(0, 1 - Math.hypot(p.x - LOC.bazar[0], p.z - LOC.bazar[1]) / 50) * (this.pop.crowd.length ? 1 : 0.4),
      engine: v && (v.type === 'cng' || v.type === 'van' || v.type === 'bike') ? Math.abs(v.speed) / v.spec.maxSpeed : roadNoise,
      dt,
    });
    this.saveT += dt;
    if (this.saveT > 30) {
      this.saveT = 0;
      this.save();
    }
  }

  private controlPlayer(dt: number, p: Actor): void {
    const inp = this.input;
    const allow = this.controls && this.busy === 0;
    const m = allow ? inp.move() : { x: 0, y: 0, run: false, crouch: false };
    const v = this.playerVehicle;
    if (v) {
      this.driveVehicle(dt, v, m);
      if (allow && inp.consume('vehicle')) this.dismount();
      if (allow && inp.consume('horn')) audio.sfx(v.spec.bell === 'bell' ? 'bell' : 'horn');
      return;
    }
    const b = this.cam.basis();
    let dx = b.fx * m.y + b.rx * m.x;
    let dz = b.fz * m.y + b.rz * m.x;
    if (!allow) dx = dz = 0;
    const mud = this.mudAt(p.x, p.z);
    p.speedMul = 1 - mud * 0.38;
    // slipping on kada: sharp turns while running in deep mud
    if (mud > 0.5 && m.run && p.speed > 4 && p.state === 'normal') {
      const want = Math.atan2(dx, dz);
      let d = want - p.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (Math.abs(d) > 1.4 && Math.random() < 0.35) {
        p.slip();
        audio.sfx('mud');
        this.fx.emit('mud', p.x, p.y + 0.2, p.z, 18, 1.4);
        void audio.voice('r_orebaba', { interrupt: false });
        this.ui.toast(L('কাদায় পিছলে গেলে! আস্তে দৌড়াও।', 'Slipped in the mud! Run carefully.'), 2);
      }
    }
    // sprint and stamina: Shift / Run button sprints and drains stamina; empty stamina leaves you winded
    const moving = Math.hypot(dx, dz) > 0.05;
    const sprinting = m.run && moving && !m.crouch;
    let run = sprinting;
    if (p.winded && sprinting && !p.swimming) {
      run = true;
      p.speedMul *= 3.1 / p.runSpeed; // jog, can't sprint
    }
    p.step(dt, dx, dz, run, this.world.col, m.crouch, this.world.water.floodY(), true);
    this.tickStamina(dt, p, sprinting, moving);
    if (p.swimming !== this.wasSwimming) {
      this.wasSwimming = p.swimming;
      if (p.swimming) {
        audio.sfx('splash', 0.9);
        this.fx.emit('splash', p.x, p.y + 1.3, p.z, 22, 1.6);
        this.lensWet = 1;
        this.cam.shake(0.15);
        haptic(30);
        if (!this.state.flags.swamOnce) {
          this.state.flags.swamOnce = true;
          this.ui.toast(L('সাঁতার! Shift চেপে জোরে সাঁতরাও, তবে দম ফুরিয়ে যায়।', 'Swimming! Hold Shift to swim faster, but it costs stamina.'), 3.5);
        }
      }
    }
    if (allow) {
      if (inp.consume('punch')) this.playerAttack(p, 'punch');
      if (inp.consume('push')) this.playerAttack(p, 'push');
      if (inp.consume('lathi')) this.playerAttack(p, 'lathi');
      if (inp.consume('jump')) p.jump();
      if (inp.consume('vehicle')) this.tryMount(p);
      if (inp.peek('interact')) this.interactBuffered = true;
    }
    this.pop.resolveAttack(p);
    // footsteps, strokes & mud splashes
    this.stepT += dt * (p.swimming ? 2.2 + p.anim.speed : p.anim.speed);
    if (this.stepT > 1.6) {
      this.stepT = 0;
      if (p.swimming) {
        const sy = this.world.water.floodY() > -50 ? this.world.water.floodY() : p.y + 1.3;
        audio.sfx('splash', p.anim.speed > 0.4 ? 0.28 : 0.12);
        this.fx.emit('splash', p.x + Math.sin(p.yaw) * 0.6, Math.max(sy, p.y + 1.25), p.z + Math.cos(p.yaw) * 0.6, p.anim.speed > 0.4 ? 6 : 2, 0.7);
      } else if (mud > 0.3) {
        audio.sfx('mud', 0.4);
        this.fx.emit('mud', p.x, p.y + 0.05, p.z, 4, 0.6);
      } else if (this.world.water.floodY() > p.y) {
        audio.sfx('splash', 0.3);
        this.fx.emit('splash', p.x, this.world.water.floodY(), p.z, 5);
      } else {
        audio.sfx('step', 0.6);
        if (p.speed > 4) this.fx.emit('dust', p.x, p.y + 0.1, p.z, 2, 0.5);
      }
    }
    // knocked out
    if (p.state === 'down' && p.stateT > 2.5) void this.playerKO(p);
  }

  private wasSwimming = false;
  private staminaRest = 0;
  private tickStamina(dt: number, p: Actor, sprinting: boolean, moving: boolean): void {
    const st = { value: p.stamina, winded: p.winded, rest: this.staminaRest };
    const ev = stepStamina(st, dt, { sprinting, moving, swimming: p.swimming, speed: p.speed });
    p.stamina = st.value;
    p.winded = st.winded;
    this.staminaRest = st.rest;
    if (ev === 'winded') {
      audio.sfx('push', 0.25);
      this.ui.toast(L('দম ফুরিয়ে গেছে! একটু জিরিয়ে নাও।', 'Out of breath! Take a moment.'), 2);
    }
    this.ui.stamina(p.stamina / 100, p.winded);
  }

  private playerAttack(p: Actor, kind: 'punch' | 'push' | 'lathi'): void {
    if (p.startAttack(kind)) {
      audio.sfx('whoosh', 0.6);
      if (kind === 'lathi') this.cam.fovKick = -3;
    }
  }

  private koBusy = false;
  private async playerKO(p: Actor): Promise<void> {
    if (this.koBusy) return;
    this.koBusy = true;
    await this.ui.fade(true);
    p.revive(Math.round(p.maxHp * 0.7));
    p.place(p.x - Math.sin(p.yaw) * 4, p.z - Math.cos(p.yaw) * 4);
    applyEffects(this.state, { astha: -1 });
    this.state.knockouts++;
    this.ui.updateMeters(this.state);
    await this.ui.fade(false);
    this.ui.toast(L('জ্ঞান ফিরলো! আবার চেষ্টা করো, ধাক্কা (K) দিয়ে দূরে রাখো।', 'You came to! Try again, use push (K) to keep them away.'), 3);
    this.koBusy = false;
  }

  private onHit(a: Actor, v: Actor, ko: boolean, kind: string): void {
    const me = this.player();
    audio.sfx(kind === 'lathi' ? 'lathi' : kind === 'push' ? 'push' : 'punch');
    this.fx.emit('star', v.x, v.y + 1.5, v.z, ko ? 14 : 6);
    this.fx.emit('dust', v.x, v.y + 0.2, v.z, 4);
    if (a === me || v === me) {
      haptic(v === me ? (ko ? [60, 40, 90] : 40) : ko ? 45 : 18);
      this.hitstop(ko ? 0.12 : 0.06);
      this.cam.shake(ko ? 0.6 : kind === 'lathi' ? 0.45 : 0.3);
    }
    if (v === me) this.ui.hurt();
    if (ko) {
      audio.sfx('fall');
      if (Math.random() < 0.6) void audio.voice(Math.random() < 0.5 ? 'r_uff' : 'r_bachao', { interrupt: false });
    }
    // punching innocent villagers has consequences
    if (a === me && v.team === 'neutral' && !this.pop.fighters.includes(v)) {
      applyEffects(this.state, { astha: -2, bhoy: 2, heat: 1 });
      this.ui.updateMeters(this.state);
      v.ai = 'flee';
      void audio.voice('r_orebaba', { interrupt: false });
      if (this.state.heat >= 2 && !this.chasing && this.director.objective?.kind !== 'escape') this.startFreeChase();
    }
  }

  // ───────── vehicles ─────────
  private nearestVehicle(p: Actor): Vehicle | null {
    let best: Vehicle | null = null;
    let bd = Infinity;
    // two loops instead of a spread copy: this runs every frame
    for (const list of [this.pop.parked, this.pop.traffic]) {
      for (const v of list) {
        if (!v.spec.drivable) continue;
        const d = Math.hypot(v.x - p.x, v.z - p.z);
        if (d < (v.spec.reach ?? 3.4) && d < bd) {
          bd = d;
          best = v;
        }
      }
    }
    return best;
  }

  private tryMount(p: Actor): void {
    const v = this.nearestVehicle(p);
    if (!v) return;
    if (this.pop.traffic.includes(v)) {
      // hop on a moving rickshaw / CNG: driver gets off, politely
      const d = v.driver as Actor | null;
      if (d) {
        d.state = 'normal';
        d.vehicle = null;
        d.place(v.x + 2, v.z);
        d.ai = 'wander';
        d.home.set(v.x, v.z);
        void audio.voice('r_wow', { interrupt: false });
      }
      this.pop.traffic = this.pop.traffic.filter((t) => t !== v);
      this.pop.parked.push(v);
      v.ai = null;
      v.driver = null;
    }
    this.mountPlayer(v);
  }

  mountPlayer(v: Vehicle): void {
    const p = this.player();
    this.playerVehicle = v;
    p.state = 'vehicle';
    p.vehicle = v;
    v.driver = p;
    audio.sfx(v.spec.bell === 'bell' ? 'bell' : 'horn', 0.6);
  }

  dismount(): void {
    const v = this.playerVehicle;
    if (!v) return;
    const p = this.player();
    this.playerVehicle = null;
    v.driver = null;
    v.speed = 0;
    v.stuck = 0;
    this.ui.stuck(null);
    p.vehicle = null;
    p.state = 'normal';
    if (v.spec.water) {
      // step onto the nearest bank within reach, otherwise slip into the water and swim
      let best: [number, number] | null = null;
      let bd = Infinity;
      for (let r = 2; r <= 9; r += 1)
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
          const x = v.x + Math.sin(a) * r;
          const z = v.z + Math.cos(a) * r;
          if (waterSurface(x, z, this.world.water.floodY()) - groundAt(x, z) < 0.3 && this.world.col.walkable(x, z) && r < bd) {
            bd = r;
            best = [x, z];
          }
        }
      if (best) p.place(best[0], best[1], v.yaw);
      else {
        p.place(v.x + Math.cos(v.yaw) * 1.8, v.z - Math.sin(v.yaw) * 1.8, v.yaw);
        p.y = this.boatY(v) - 0.4;
      }
      return;
    }
    const side = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw)).multiplyScalar(v.spec.radius + 0.7);
    p.place(v.x + side.x, v.z + side.z, v.yaw);
  }

  private driveVehicle(dt: number, v: Vehicle, m: { x: number; y: number }): void {
    const sp = v.spec;
    if (sp.water) {
      this.rowBoat(dt, v, m);
      return;
    }
    const mud = this.mudAt(v.x, v.z);
    const flooded = this.world.water.floodY() > groundAt(v.x, v.z) + 0.25;
    const cap = sp.maxSpeed * (1 - mud * (v.type === 'cng' || v.type === 'van' ? 0.3 : 0.45)) * (flooded ? 0.5 : 1);
    // wheel stuck in kada: mash forward to break free
    if (v.stuck > 0) {
      const fwd = m.y > 0.6 ? 1 : 0;
      if (fwd && !this.lastFwd) this.stuckPresses++;
      if (this.input.isTouch && fwd) this.stuckPresses += dt * 2.5;
      this.lastFwd = fwd;
      v.stuck -= dt * 0.15;
      const need = 7;
      this.ui.stuck(Math.min(1, this.stuckPresses / need));
      if (Math.random() < dt * 8) this.fx.emit('mud', v.x - Math.sin(v.yaw) * 0.8, v.y + 0.3, v.z - Math.cos(v.yaw) * 0.8, 4, 0.8);
      if (this.stuckPresses >= need || v.stuck <= 0) {
        v.stuck = 0;
        this.ui.stuck(null);
        v.speed = 2.5;
        audio.sfx('mud');
        this.fx.emit('mud', v.x, v.y + 0.3, v.z, 20, 1.5);
      }
      v.speed = 0;
      v.updateVisual(dt, this.time, groundAt(v.x, v.z));
      return;
    }
    const throttle = m.y;
    if (throttle > 0.05) v.speed += sp.accel * throttle * dt;
    else if (throttle < -0.05) v.speed += sp.accel * throttle * dt * (v.speed > 0 ? 1.6 : 0.5);
    else v.speed *= Math.max(0, 1 - dt * 1.4);
    v.speed = Math.max(-cap * 0.35, Math.min(cap, v.speed));
    const steer = -m.x;
    v.steer += (steer - v.steer) * Math.min(1, dt * 6);
    v.yaw += v.steer * sp.turn * dt * Math.min(1, Math.abs(v.speed) / 3) * Math.sign(v.speed || 1);
    // mud slides the back end a little
    const slide = mud * 0.6 * Math.sin(this.time * 3) * Math.min(1, Math.abs(v.speed) / 4);
    let nx = v.x + Math.sin(v.yaw) * v.speed * dt + Math.cos(v.yaw) * slide * dt;
    let nz = v.z + Math.cos(v.yaw) * v.speed * dt - Math.sin(v.yaw) * slide * dt;
    if (!this.world.col.walkable(nx, nz)) {
      nx = v.x;
      nz = v.z;
      v.speed *= -0.3;
      audio.sfx('push', 0.4);
    }
    const out = { x: nx, z: nz };
    this.world.col.resolve(nx, nz, sp.radius, out);
    if (Math.hypot(out.x - nx, out.z - nz) > 0.05) v.speed *= 0.7;
    v.x = out.x;
    v.z = out.z;
    v.wobble = mud;
    // stuck chance in deep mud for pedal vehicles
    if (mud > 0.55 && Math.abs(v.speed) > 2 && (v.type === 'rickshaw' || v.type === 'cycle') && Math.random() < dt * 0.09) {
      v.stuck = 1;
      this.stuckPresses = 0;
      void audio.voice('r_orebaba', { interrupt: false });
    }
    if (mud > 0.3 && Math.abs(v.speed) > 2 && Math.random() < dt * 10) this.fx.emit('mud', v.x - Math.sin(v.yaw) * 1, v.y + 0.25, v.z - Math.cos(v.yaw) * 1, 2, 0.6);
    if (flooded && Math.abs(v.speed) > 1 && Math.random() < dt * 12) this.fx.emit('splash', v.x, this.world.water.floodY(), v.z, 3, 1);
    // puddle spray on fast vehicles in the monsoon reaches the lens now and then
    if ((flooded || mud > 0.5) && Math.abs(v.speed) > 6 && Math.random() < dt * 0.4) this.lensWet = Math.max(this.lensWet, 0.55);
    v.updateVisual(dt, this.time, groundAt(v.x, v.z));
  }

  /** Nouka: slow, heavy turning, glides on after you stop rowing; only where the water is deep enough. */
  private rowBoat(dt: number, v: Vehicle, m: { x: number; y: number }): void {
    const sp = v.spec;
    const throttle = m.y;
    if (Math.abs(throttle) > 0.05) v.speed += sp.accel * throttle * dt;
    else v.speed *= Math.max(0, 1 - dt * 0.35);
    v.speed = Math.max(-sp.maxSpeed * 0.4, Math.min(sp.maxSpeed, v.speed));
    v.steer += (-m.x - v.steer) * Math.min(1, dt * 3);
    v.yaw += v.steer * sp.turn * dt * (0.35 + Math.min(1, Math.abs(v.speed) / 2));
    const nx = v.x + Math.sin(v.yaw) * v.speed * dt;
    const nz = v.z + Math.cos(v.yaw) * v.speed * dt;
    if (waterSurface(nx, nz, this.world.water.floodY()) - groundAt(nx, nz) > 0.75) {
      v.x = nx;
      v.z = nz;
    } else {
      v.speed *= -0.25; // bumped the bank
      audio.sfx('push', 0.25);
    }
    if (Math.abs(v.speed) > 2.8 && Math.random() < dt * 0.15) this.lensWet = Math.max(this.lensWet, 0.35);
    if (Math.abs(v.speed) > 0.6 && Math.random() < dt * 6) this.fx.emit('splash', v.x - Math.sin(v.yaw) * 2.4, this.boatY(v) + 0.05, v.z - Math.cos(v.yaw) * 2.4, 2, 0.5);
    v.updateVisual(dt, this.time, this.boatY(v));
  }

  boatY(v: { x: number; z: number }): number {
    return waterSurface(v.x, v.z, this.world.water.floodY()) - 0.12;
  }

  // ───────── free roam: kissa, side missions, dev house ─────────
  private sideBusy = false;
  private freeRoam(dt: number, p: Actor): void {
    const s = this.state;
    let prompt: string | null = this.busy > 0 ? null : this.storyPrompt;
    const interact = this.interactBuffered && this.controls && this.busy === 0 && !this.playerVehicle;
    let handled = false;
    if (!this.playerVehicle && !prompt) {
      // vehicles
      if (this.nearestVehicle(p)) prompt = 'vehicle';
      // lanterns
      for (const l of this.world.lanterns) {
        if (l.collected) continue;
        if (Math.hypot(l.pos[0] - p.x, l.pos[1] - p.z) < 2.2) {
          prompt = 'kissa';
          if (interact && this.input.consume('interact')) {
            handled = true;
            void this.readKissa(l.id, l.mesh);
          }
        }
      }
      // side missions (free roam between objectives, chapter 2+)
      if (s.chapter >= 2 && !this.sideBusy && this.director.objective?.kind !== 'escape') {
        for (const id of Object.keys(MG.SIDE_SPOTS) as MG.SideId[]) {
          const sp = MG.SIDE_SPOTS[id];
          if (Math.hypot(sp[0] - p.x, sp[1] - p.z) < 2.8) {
            prompt = 'side';
            this.ui.prompt('side');
            if (interact && this.input.consume('interact')) {
              handled = true;
              void this.runSide(id);
            }
          }
        }
      }
      // chairman's walkabout: greet villagers once you have won (kolakuli, handshake, chocolate, salaam)
      if (!prompt && (s.flags.won || s.chapter >= 6) && s.active === 'rahim' && !this.greetBusy) {
        const g = this.greetTarget(p);
        if (g) {
          prompt = g.kind;
          if (interact && this.input.consume('interact')) {
            handled = true;
            void this.freeGreet(g.kind, g.actor);
          }
        }
      }
      // developer house easter egg
      const dv = this.world.devVisit;
      if (Math.hypot(dv.x - p.x, dv.z - p.z) < 2.4) {
        prompt = 'dev';
        if (interact && this.input.consume('interact')) {
          handled = true;
          void this.devHouse();
        }
      }
    }
    if (prompt !== this.prompted) {
      this.prompted = prompt;
      if (prompt === 'side') {
        const id = (Object.keys(MG.SIDE_SPOTS) as MG.SideId[]).find((k) => Math.hypot(MG.SIDE_SPOTS[k][0] - p.x, MG.SIDE_SPOTS[k][1] - p.z) < 2.8)!;
        const lvl = s.side[id];
        this.ui.prompt(`${L(MG.SIDE_NAMES[id][0], MG.SIDE_NAMES[id][1])} · ${L('লেভেল', 'Level')} ${num(Math.min(10, lvl + 1))}`, 'E');
      } else this.ui.prompt(prompt, prompt === 'vehicle' ? 'F' : 'E');
    }
    if (!handled && this.interactBuffered && !this.input.peek('interact')) this.interactBuffered = false;
    this.interactBuffered = this.input.peek('interact');
    void dt;
  }

  // ───────── chairman's visit: kolakuli, handshake, chocolate, salaam ─────────
  private greetBusy = false;
  private greeted = new Set<number>();

  private greetKindFor(a: Actor): GreetKind | 'salam' {
    const sp = a.spec;
    if (sp.outfit === 'kid') return 'chocolate';
    if (sp.outfit === 'sari' || sp.outfit === 'salwar') return 'salam';
    if (sp.tupi || sp.beard || (sp.hair ?? 0) > 0x909090) return 'hug';
    return 'handshake';
  }

  private greetTarget(p: Actor): { actor: Actor; kind: GreetKind | 'salam' } | null {
    let best: Actor | null = null;
    let bd = 1.9;
    for (const list of [this.pop.ambient, this.pop.story.values()]) {
      for (const a of list) {
        if (a === p || !a.root.visible || a.state !== 'normal' || this.greeted.has(a.id) || a.variant === 'greet') continue;
        const d = a.distTo(p);
        if (d < bd) {
          bd = d;
          best = a;
        }
      }
    }
    return best ? { actor: best, kind: this.greetKindFor(best) } : null;
  }

  private async freeGreet(kind: GreetKind | 'salam', a: Actor): Promise<void> {
    this.greeted.add(a.id);
    await this.greetWith(kind, this.player(), [a]);
    const n = (this.state.greets ?? 0) + 1;
    this.state.greets = n;
    if (n <= 12) {
      applyEffects(this.state, { astha: 1 });
      this.ui.updateMeters(this.state);
    }
  }

  /** Story objective c6_visit: greet whoever waits at this spot. */
  async greet(kind: GreetKind, at: V2): Promise<void> {
    const partners = [...this.pop.story.values()].filter((a) => a.root.visible && Math.hypot(a.x - at[0], a.z - at[1]) < 2.6);
    partners.sort((a, b) => Math.hypot(a.x - at[0], a.z - at[1]) - Math.hypot(b.x - at[0], b.z - at[1]));
    await this.greetWith(kind, this.player(), partners);
    for (const a of partners) this.greeted.add(a.id);
  }

  /** Plays a two-person greeting with a side-on cinematic shot, voice line and subtitle. */
  private async greetWith(kind: GreetKind | 'salam', p: Actor, partners: Actor[]): Promise<void> {
    const a = partners[0];
    if (!a || this.greetBusy) return;
    this.greetBusy = true;
    this.ui.prompt(null);
    this.busy++;
    this.setControls(false);
    if (this.playerVehicle) this.dismount();
    try {
      const gap = kind === 'hug' ? 0.7 : kind === 'handshake' ? 0.95 : kind === 'chocolate' ? 0.8 : 1.6;
      const ang = Math.atan2(p.x - a.x, p.z - a.z) || 0;
      p.place(a.x + Math.sin(ang) * gap, a.z + Math.cos(ang) * gap);
      p.faceTo(a);
      a.faceTo(p);
      a.ai = 'idle';
      a.speed = 0;
      for (const o of partners.slice(1)) {
        o.faceTo(p);
        o.ai = 'idle';
      }
      // side-on two-shot: camera perpendicular to the pair, slightly low, slow push-in
      const mx = (a.x + p.x) / 2;
      const mz = (a.z + p.z) / 2;
      const nx = Math.cos(ang);
      const nz = -Math.sin(ang);
      const y = groundAt(mx, mz);
      const near = kind === 'chocolate' ? 3.6 : 3.0;
      // pick the side of the pair with a clear view (no wall, haystack or tree trunk in the way)
      const clear = (sx: number) => {
        for (let k = 0.6; k <= 1; k += 0.2) {
          const x = mx + nx * near * sx * k;
          const z = mz + nz * near * sx * k;
          if (this.world.col.insideBox(x, z) || !this.pointFree(x, z, 0.5)) return false;
        }
        return true;
      };
      const sx = clear(1) ? 1 : clear(-1) ? -1 : 1;
      this.cam.cine(new THREE.Vector3(mx + nx * near * sx, y + 1.35, mz + nz * near * sx), new THREE.Vector3(mx, y + (kind === 'chocolate' ? 0.9 : 1.3), mz));
      const pick = (pre: string) => {
        const list = GREET.filter((g) => g.id.startsWith(pre));
        return list[Math.floor(Math.random() * list.length)];
      };
      let bark = pick('g_rahim');
      let speaker = 'rahim';
      if (kind === 'hug') {
        p.holdPose = a.holdPose = 'hug';
        bark = pick('g_elder');
        speaker = 'elder';
        haptic([25, 120, 25, 120, 25]);
      } else if (kind === 'handshake') {
        p.holdPose = a.holdPose = 'handshake';
        bark = pick('g_farmer');
        speaker = a.name === 'krishok' ? 'krishok' : 'villager';
        haptic(35);
      } else if (kind === 'chocolate') {
        p.holdPose = 'give';
        p.setProp('gift');
        for (const k of partners) k.holdPose = 'receive';
        bark = pick('g_kid');
        speaker = 'boy';
        haptic([15, 40, 15]);
      } else {
        p.holdPose = a.holdPose = 'wave';
        bark = GREET.find((g) => g.id === 'g_woman_0')!;
        speaker = 'woman';
      }
      void audio.voice('g_rahim_0', { interrupt: true, vol: 0.9 });
      await this.waitGame(0.9);
      if (kind === 'chocolate') {
        p.setProp(null);
        audio.sfx('cheer', 0.6);
        this.fx.emit('confetti', a.x, a.y + 1.2, a.z, 26, 1.4);
      }
      const dur = await audio.voice(bark.id);
      await this.ui.line(speaker, tr(bark), Math.max(1800, dur * 1000 + 300));
      this.ui.endDialogue();
    } finally {
      p.holdPose = null;
      p.setProp(null);
      for (const o of partners) o.holdPose = kind === 'chocolate' ? 'cheer' : null;
      if (kind === 'chocolate') setTimeout(() => partners.forEach((o) => o.holdPose === 'cheer' && (o.holdPose = null)), 4000);
      this.cam.release();
      this.setControls(true);
      this.busy--;
      this.greetBusy = false;
    }
  }

  /** True when no collider overlaps a circle of radius r at (x,z). */
  private pointFree(x: number, z: number, r: number): boolean {
    const o = { x, z };
    this.world.col.resolve(x, z, r, o);
    return Math.hypot(o.x - x, o.z - z) < 1e-3;
  }

  private async waitGame(secs: number): Promise<void> {
    let t = 0;
    while (t < secs) t += await this.frame();
  }

  private async readKissa(id: string, mesh: THREE.Group): Promise<void> {
    const i = +id.replace('kissa', '');
    mesh.visible = false;
    const lan = this.world.lanterns.find((l) => l.id === id);
    if (lan) lan.collected = true;
    this.state.collected.push(id);
    applyEffects(this.state, { astha: 1 });
    this.ui.updateMeters(this.state);
    audio.sfx('note');
    await this.modalWrap(() => this.ui.modal(`<h2 class="with-ico">${icon('lantern', 22)}${L('গ্রামের কিসসা', 'Village story')} ${num(this.state.collected.length)}/${num(27)}</h2><p class="meta">${L(villageAt(mesh.position.x, mesh.position.z).bn, villageAt(mesh.position.x, mesh.position.z).en)} · ${L('ওয়ার্ড', 'Ward')} ${num(wardOf(mesh.position.x, mesh.position.z))}</p><p style="font-size:19px">${tr(KISSA[i])}</p>`, [{ label: L('আহা!', 'Lovely!'), primary: true }]));
    if (this.state.collected.length === 27) this.ui.toast(L('সব ২৭টা কিসসা সংগ্রহ! তুমি নিজামপুরের জীবন্ত ইতিহাস।', 'All 27 stories collected! You are Nijampur\'s living history.'), 5);
    this.save();
  }

  private async devHouse(): Promise<void> {
    void audio.voice('meme_salam');
    await this.modalWrap(() =>
      this.ui.modal(
        `<h2 class="with-ico">${icon('monitor', 22)}FS FOISAL IQBAL</h2><p class="meta">Developers House</p><p>${L('স্বাগতম! এই ঘরেই নিজামপুরের প্রতিটা রাস্তা, বাঁশ আর কাদা কোড করা হয়েছে। মনিটরে এখনো একটা বাগ জ্বলছে… কিন্তু চা ঠান্ডা হয়ে গেছে।', 'Welcome! Every road, bamboo pole and puddle of Nijampur was coded in this room. One bug still glows on the monitor… but the tea has gone cold.')}</p><p class="meta">${L('ইস্টার এগ: ডেভেলপারের দোয়া পেলে আস্থা +৩', 'Easter egg: the developer\'s blessing gives +3 trust')}</p>`,
        [{ label: L('ধন্যবাদ, ডেভেলপার ভাই!', 'Thanks, developer bhai!'), primary: true }],
      ),
    );
    if (!this.state.flags.devVisited) {
      this.state.flags.devVisited = true;
      applyEffects(this.state, { astha: 3 });
      this.ui.updateMeters(this.state);
      audio.sfx('success');
    }
  }

  private async runSide(id: MG.SideId): Promise<void> {
    const s = this.state;
    if (s.side[id] >= 10) {
      this.ui.toast(L('এই মিশনের সব ১০ লেভেল শেষ! তুমি চ্যাম্পিয়ন।', 'All 10 levels done here! You are the champion.'));
      return;
    }
    this.sideBusy = true;
    this.ui.prompt(null);
    const prevMarkers = this.markerList;
    let ok = false;
    try {
      if (id === 'tea') ok = await MG.teaShift(this);
      else if (id === 'fish') ok = await MG.fishing(this);
      else if (id === 'race') ok = await MG.rickshawRace(this);
      else ok = await MG.football(this);
    } finally {
      this.sideBusy = false;
      this.markers(prevMarkers);
    }
    if (ok) {
      s.side[id]++;
      const reward = 1500 * s.side[id];
      applyEffects(s, { taka: reward, astha: 2 });
      audio.sfx('success');
      this.ui.toast(L(`জিতেছো! লেভেল ${num(s.side[id])} · ${taka(reward)} আর আস্থা +২`, `You won! Level ${s.side[id]} · ${taka(reward)} and trust +2`), 4);
    } else {
      audio.sfx('fail');
      this.ui.toast(L('এবার হলো না। আবার চেষ্টা করো!', 'Not this time. Try again!'), 3);
    }
    this.ui.updateMeters(s);
    this.save();
  }

  // ───────── police chase in free roam ─────────
  private startFreeChase(): void {
    this.chasing = true;
    this.freeChase = true;
    this.pop.startChase(this.player());
    audio.sfx('siren');
    void audio.voice('r_police', { interrupt: false });
    this.ui.toast(L('পুলিশ ধাওয়া করছে! দূরে পালাও।', 'The police are chasing you! Get away.'), 3);
  }

  private tickFreeChase(): void {
    const p = this.player();
    const oc = this.pop.police[0];
    if (!oc) return;
    if (this.pop.chaseCaughtT > 1) {
      this.chasing = false;
      this.freeChase = false;
      this.pop.stopChase();
      void this.thanaSequence(false);
    } else if (oc.distTo(p) > 70) {
      this.chasing = false;
      this.freeChase = false;
      this.pop.stopChase();
      this.state.heat = Math.max(0, this.state.heat - 1);
      this.ui.toast(L('পুলিশকে ফাঁকি দিলে!', 'You lost the police!'), 3);
    }
  }

  private async thanaSequence(story: boolean): Promise<void> {
    this.busy++;
    this.setControls(false);
    void audio.voice('caught');
    await this.ui.fade(true);
    if (this.playerVehicle) this.dismount();
    this.teleport([LOC.thana[0] + 4, LOC.thana[1] - 8]);
    const oc = this.pop.cast.get('oc')!;
    oc.place(LOC.thana[0] + 4, LOC.thana[1] - 5.5, Math.PI);
    this.player().faceTo(oc);
    await this.ui.fade(false);
    const fine = 3000 + this.state.heat * 2000;
    const c = await this.ui.choose('oc', L('থানায় স্বাগতম! মারামারির মামলা। জামিনের ব্যবস্থা কেমনে করবেন?', 'Welcome to the station! A brawling case. How will you arrange bail?'), [
      { text: L(`আদালতের নিয়মে জরিমানা দিবো (${taka(fine)})`, `Pay the court fine by the rules (${taka(fine)})`), fx: L('সততা +২', 'honesty +2') },
      { text: L('মুরুব্বি চাচাকে জামিনদার ডাকবো (সময় লাগবে)', 'Call Murobbi Chacha as guarantor (takes time)'), fx: L('আস্থা −২', 'trust −2') },
    ]);
    if (c === 0) applyEffects(this.state, { taka: -fine, sotota: 2 });
    else {
      applyEffects(this.state, { astha: -2 });
      this.state.timeOfDay = (this.state.timeOfDay + 3) % 24;
    }
    if (!story) this.state.arrests++;
    this.state.heat = 0;
    await this.ui.line('oc', L('আজ প্রথমবার মাফ কইরা দিলাম। দ্বিতীয়বার হইলে… চা খাওয়াইতে হবে।', 'I\'ll let you off this first time. Next time… you\'re buying the tea.'), 3200);
    this.ui.endDialogue();
    this.ui.updateMeters(this.state);
    this.setControls(true);
    this.busy--;
  }

  // ───────── pause / wheel ─────────
  private async modalWrap<T>(f: () => Promise<T>): Promise<T> {
    this.busy++;
    this.input.reset();
    if (document.pointerLockElement) document.exitPointerLock();
    try {
      return await f();
    } finally {
      this.busy--;
      this.input.clearPressed();
    }
  }

  private async openPause(): Promise<void> {
    await this.modalWrap(async () => {
      for (;;) {
        const c = await Menus.pauseMenu(this.ui, this.state);
        if (c === 'resume') return;
        if (c === 'settings') await Menus.settingsMenu(this.ui, this.settings, (s) => this.applySettings(s), () => this.effectiveQuality());
        if (c === 'memes') await Menus.memeBoard(this.ui, audio);
        if (c === 'help') await Menus.helpPanel(this.ui, this.input.isTouch);
        if (c === 'save') {
          this.save();
          this.ui.toast(L('সেভ হয়েছে', 'Saved'), 2);
          return;
        }
        if (c === 'chapters') {
          const n = await Menus.chapterSelect(this.ui, Math.min(7, this.state.chapter));
          if (n) {
            this.resetTransient();
            void this.director.jumpTo(n);
            return;
          }
        }
        if (c === 'title') {
          this.save();
          location.reload();
          return;
        }
      }
    });
  }

  private resetTransient(): void {
    this.pop.endFight();
    this.pop.stopChase();
    this.pop.stopProcession();
    this.chasing = false;
    this.ui.timer(null);
    this.ui.prompt(null);
    this.checkpoint(null);
    if (this.playerVehicle) this.dismount();
  }

  private async openMap(): Promise<void> {
    const pp = this.playerPos();
    const v = this.playerVehicle;
    const heading = v ? v.yaw : this.player().yaw;
    const markers: MapMarker[] = this.markerList.map((m) => ({ x: m[0], z: m[1], color: '#ffb703' }));
    await this.modalWrap(() => this.ui.fullMap(pp.x, pp.z, heading, markers));
  }

  private async openWheel(): Promise<void> {
    const c = await this.modalWrap(() => Menus.charWheel(this.ui, this.state.unlocked, this.state.active));
    if (!c || c === this.state.active) return;
    const forced = this.director.objective?.as;
    if (forced && forced !== c && this.director.phase === 'active') this.ui.toast(L(`এই কাজটা ${tr(NAMES[forced])} করবে। কাজ শেষে আবার বদলাও।`, `${tr(NAMES[forced])} is needed for this task. Switch back afterwards.`), 3);
    await this.switchTo(c);
  }

  // ═════════════════ StoryAPI ═════════════════
  playerPos(): { x: number; z: number } {
    const v = this.playerVehicle;
    if (v) return { x: v.x, z: v.z };
    const p = this.player();
    return { x: p.x, z: p.z };
  }

  activeChar(): CharId {
    return this.state.active;
  }

  async switchTo(c: CharId): Promise<void> {
    if (this.playerVehicle) this.dismount();
    unlock(this.state, c);
    const from = this.player();
    const to = this.pop.cast.get(c)!;
    if (!to.root.visible) to.root.visible = true;
    // keep the target near where the story needs them if they're far away and idle
    this.busy++;
    this.setControls(false);
    audio.sfx('switch');
    from.ai = 'idle';
    from.speed = 0;
    from.holdPose = null;
    from.setProp(null);
    const a = new THREE.Vector3(from.x, from.y, from.z);
    const b = new THREE.Vector3(to.x, to.y, to.z);
    if (a.distanceTo(b) > 3) await this.cam.flyTo(a, b, Math.min(2.6, 1.2 + a.distanceTo(b) / 120));
    this.state.active = c;
    to.ai = 'scripted';
    to.revive(to.maxHp);
    to.team = c === 'kalu' ? 'kalu' : c === 'oc' ? 'police' : 'rahim';
    this.cam.yaw = to.yaw + Math.PI;
    this.setControls(true);
    this.busy--;
    this.ui.toast(tr(NAMES[c]), 1.6);
  }

  teleport(p: V2): void {
    if (this.playerVehicle) this.dismount();
    const a = this.player();
    a.place(p[0], p[1], a.yaw);
  }

  setEnv(s: Setup): void {
    const st = this.state;
    const env = this.world.env;
    if (s.time !== undefined) st.timeOfDay = s.time;
    if (s.season) {
      st.season = s.season;
      this.world.setSeason(s.season, s.season === 'borsha' ? 1 : 0);
    }
    if (s.rain !== undefined) {
      st.rain = s.rain;
      env.rainTarget = s.rain;
    }
    if (s.fog !== undefined) env.fogTarget = s.fog;
    if (s.flood !== undefined) {
      this.flood = s.flood;
      this.world.col.blockRiver = true;
    }
    if (s.crowd !== undefined) this.pop.setCrowd(s.crowd);
  }

  async dialog(d: Dialog & { at?: V2 }): Promise<number> {
    return this.modalWrap(async () => {
      await this.playLines(d.lines, d.at);
      let pick = -1;
      if (d.choices) {
        const last = d.lines[d.lines.length - 1];
        pick = await this.ui.choose(last?.s ?? 'rahim', last ? tr(last) : '', d.choices.map((c) => ({ text: tr(c), fx: fxLabel(c.fx) })));
        audio.sfx('click');
      }
      this.ui.endDialogue();
      this.cam.release();
      return pick;
    }).then((r) => {
      this.afterFx();
      return r;
    });
  }

  async lines(lines: Line[], at?: V2): Promise<void> {
    await this.modalWrap(async () => {
      await this.playLines(lines, at);
      this.ui.endDialogue();
      this.cam.release();
    });
    this.afterFx();
  }

  private afterFx(): void {
    this.ui.updateMeters(this.state);
  }

  private speakerActor(s: Speaker): Actor | null {
    const c = this.pop.cast.get(s as CharId);
    if (c && c.root.visible) return c;
    for (const [k, a] of this.pop.story) if (k === s || k.startsWith(`${s}:`)) return a;
    return null;
  }

  private async playLines(lines: Line[], at?: V2): Promise<void> {
    const me = this.player();
    for (const l of lines) {
      let sa = l.s === 'narrator' ? null : this.speakerActor(l.s);
      // bring a far-away speaker into the scene so the shot frames them
      if (!sa && l.s !== 'narrator' && l.s !== me.name) {
        const ox = me.x + Math.sin(me.yaw) * 2.6;
        const oz = me.z + Math.cos(me.yaw) * 2.6;
        this.pop.placeStory(l.s, [ox, oz]);
        sa = this.speakerActor(l.s);
      } else if (sa && sa !== me && sa.distTo(me) > 14) {
        const ang = me.yaw + (sa.id % 2 ? 0.5 : -0.5);
        const spot: [number, number] = [me.x + Math.sin(ang) * 2.8, me.z + Math.cos(ang) * 2.8];
        sa.place(spot[0], spot[1]);
      }
      const other = sa === me ? (at ? this.nearestStoryActor(at) : null) : me;
      if (sa && other) {
        sa.faceTo(other);
        other.faceTo(sa);
        sa.talking = 3;
        this.cam.dialogueShot(new THREE.Vector3(sa.x, sa.y, sa.z), new THREE.Vector3(other.x, other.y, other.z), true);
      } else if (sa) {
        this.cam.dialogueShot(new THREE.Vector3(sa.x, sa.y, sa.z), null, true);
        sa.talking = 3;
      }
      const dur = await audio.voice(l.v);
      const text = tr(l);
      const hold = dur > 0 ? dur * 1000 + 350 : Math.max(2200, text.length * 55);
      await this.ui.line(l.s, text, hold);
      audio.stopVoice();
    }
  }

  private nearestStoryActor(at: V2): Actor | null {
    let best: Actor | null = null;
    let bd = 6;
    for (const a of [...this.pop.story.values(), ...this.pop.cast.values()]) {
      if (a === this.player()) continue;
      const d = Math.hypot(a.x - at[0], a.z - at[1]);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best;
  }

  async note(id: string): Promise<void> {
    const n = NOTES[id];
    if (!n) return;
    audio.sfx('note');
    await this.modalWrap(() => Menus.noteCard(this.ui, tr(n.title), tr(n.body)));
  }

  async chapterCard(ch: Chapter): Promise<void> {
    const pp = this.playerPos();
    this.cam.establish(new THREE.Vector3(pp.x, groundAt(pp.x, pp.z), pp.z));
    await this.modalWrap(async () => {
      audio.sfx('success');
      await Menus.chapterCard(this.ui, ch.n, tr(ch.title), tr(ch.tagline));
    });
  }

  markers(points: V2[]): void {
    this.markerList = points.slice();
    // beacon pillars in the world
    while (this.beacons.length) {
      const b = this.beacons.pop()!;
      b.group.visible = false;
      this.beaconPool.push(b.group);
    }
    for (const p of points.slice(0, 12)) {
      const g = this.beaconPool.pop() ?? this.makeBeacon();
      g.visible = true;
      g.position.set(p[0], groundAt(p[0], p[1]), p[1]);
      this.beacons.push({ group: g, pos: p });
    }
  }

  private makeBeacon(): THREE.Group {
    const g = new THREE.Group();
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 30, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    pillar.position.y = 15;
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.4, 32), new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    const chev = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.8, 4), new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: 0xff8800, emissiveIntensity: 0.8 }));
    chev.rotation.x = Math.PI;
    chev.position.y = 3.2;
    g.add(pillar, ring, chev);
    this.scene.add(g);
    return g;
  }

  private updateBeacons(dt: number): void {
    const pp = this.playerPos();
    for (const b of this.beacons) {
      const d = Math.hypot(b.pos[0] - pp.x, b.pos[1] - pp.z);
      // fade the pillar as the player arrives so it never hides the character
      (b.group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = Math.min(0.16, Math.max(0, (d - 3) / 25) * 0.16);
      b.group.children[2].visible = d > 4;
      const chev = b.group.children[2];
      chev.position.y = 3.2 + Math.sin(this.time * 3) * 0.25;
      chev.rotation.y += dt * 2;
      const ring = b.group.children[1];
      ring.scale.setScalar(1 + Math.sin(this.time * 4) * 0.08);
    }
    if (this.checkpointRing.visible) this.checkpointRing.rotation.z += dt;
  }

  prompt(text: string | null): void {
    this.storyPrompt = text;
  }

  consumeInteract(): boolean {
    if (!this.controls || this.busy > 0) return false;
    return this.input.consume('interact');
  }

  placeNpc(id: Speaker, at: V2, variant?: string): void {
    const a = this.pop.placeStory(id, at, variant ?? '');
    if (a === this.player()) return;
    a.faceTo(this.player());
    this.storyNpcIds.add(id);
  }

  clearStoryNpcs(): void {
    this.pop.clearStory();
    this.storyNpcIds.clear();
  }

  spawnFight(at: V2, enemies: number, allies: number, boss: boolean): void {
    this.pop.spawnFight(at, enemies, allies, boss);
    void audio.voice('r_kalu', { interrupt: false });
  }

  enemiesLeft(): number {
    return this.pop.enemiesLeft();
  }

  endFight(): void {
    this.pop.endFight();
    audio.sfx('success');
  }

  spawnVehicle(kind: VehicleKind, at: V2): void {
    const existing = this.pop.parked.find((v) => v.type === kind && Math.hypot(v.x - at[0], v.z - at[1]) < 14);
    if (existing) return;
    this.pop.park(kind as VehicleType, at[0], at[1], 0);
  }

  inVehicle(): VehicleKind | null {
    const t = this.playerVehicle?.type;
    return t === 'van' || t === 'rickshaw' ? t : null;
  }

  checkpoint(p: V2 | null): void {
    if (!p) {
      this.checkpointRing.visible = false;
      return;
    }
    this.checkpointRing.visible = true;
    this.checkpointRing.position.set(p[0], groundAt(p[0], p[1]) + 2.5, p[1]);
    this.checkpointRing.lookAt(this.playerPos().x, this.checkpointRing.position.y, this.playerPos().z);
  }

  music(kind: 'miking' | 'song' | 'tension' | null): void {
    this.musicKind = kind;
    audio.setMusic(kind ?? 'explore');
  }

  startChase(): void {
    this.chasing = true;
    this.freeChase = false;
    this.pop.startChase(this.player());
    audio.sfx('siren');
  }

  caught(): boolean {
    return this.pop.chaseCaughtT > 1;
  }

  stopChase(): void {
    this.chasing = false;
    this.pop.stopChase();
  }

  async caughtSequence(): Promise<void> {
    await this.thanaSequence(true);
  }

  startProcession(route: V2[]): void {
    this.pop.startProcession(route);
    if (this.pop.crowd.length === 0) this.pop.setCrowd('michil');
    audio.setMusic('song');
  }

  processionDone(): boolean {
    return !!this.pop.procession?.done;
  }

  leaderPos(): V2 | null {
    const l = this.pop.procession?.leader;
    return l ? [l.x, l.z] : null;
  }

  stopProcession(): void {
    this.pop.stopProcession();
    audio.setMusic('explore');
  }

  async minigame(id: MinigameId, hard: boolean): Promise<MinigameResult> {
    if (id === 'live') return MG.liveStream(this, hard);
    if (id === 'speech') return MG.speech(this);
    if (id === 'budget') return this.modalWrap(() => MG.budget(this));
    if (id === 'ballot') return MG.ballotGuard(this, hard);
    if (id === 'line') return MG.voterLine(this);
    if (id === 'stealth') return MG.stealth(this);
    return { ok: true };
  }

  async showResult(v: { rahim: number; kalu: number; byWard: number[] }, recount: boolean): Promise<void> {
    await this.modalWrap(() => MG.showCount(this, v, recount));
  }

  build(project: string): void {
    this.world.build(project);
    if (!project.startsWith('site_')) {
      const p = this.playerPos();
      this.fx.emit('confetti', p.x, groundAt(p.x, p.z) + 3, p.z, 80, 3);
      audio.sfx('cheer');
    }
    if (project === 'goatSaved') void audio.voice('r_goat');
  }

  interactFx(kind: string, at: V2): void {
    const y = groundAt(at[0], at[1]);
    if (kind === 'poster') {
      const w = wardOf(at[0], at[1]);
      this.world.showPoster(w);
      audio.sfx('poster');
      this.fx.emit('paper', at[0], y + 2, at[1], 10);
      this.ui.toast(L(`${num(w)} নম্বর ওয়ার্ডে পোস্টার ঝুললো!`, `Poster up in Ward ${w}!`), 2);
    } else if (kind === 'relief') {
      audio.sfx('coin');
      this.fx.emit('confetti', at[0], y + 2, at[1], 20, 2);
      void audio.voice('r_wow', { interrupt: false });
    } else if (kind === 'checkpoint') audio.sfx('click');
    else if (kind === 'sleep') {
      void this.ui.fade(true).then(() => setTimeout(() => void this.ui.fade(false), 600));
    } else if (kind === 'goat') {
      this.world.goat.visible = true;
      this.world.goat.position.set(at[0] + 1, y, at[1]);
      audio.sfx('success');
    } else audio.sfx('click');
  }

  timer(seconds: number | null): void {
    this.ui.timer(seconds);
  }

  toast(text: { bn: string; en: string }): void {
    this.ui.toast(tr(text));
  }

  save(): void {
    if (!this.started) return;
    const p = this.player();
    this.state.lang = getLang();
    saveGame({ state: this.state, pos: { x: p.x, z: p.z, yaw: p.yaw }, savedAt: Date.now() });
  }

  async ending(id: EndingId, lines: Line[]): Promise<void> {
    this.endingId = id;
    await this.lines(lines, [LOC.upOffice[0], LOC.upOffice[1] + 8]);
    if (id === 'jail') {
      await this.ui.fade(true);
      this.teleport([LOC.thana[0] + 7.6, LOC.thana[1] + 8]);
      await this.ui.fade(false);
    } else {
      this.fx.emit('confetti', this.player().x, this.player().y + 3, this.player().z, 150, 4);
      audio.setMusic('song');
    }
    await this.note(`end_${id}`);
    const r = await this.modalWrap(() => Menus.endingScreen(this.ui, this.state, id, this.ui.portraits.rahim ?? ''));
    this.state.flags[`ending_${id}`] = true;
    this.save();
    if (r === 'title') location.reload();
    else this.ui.toast(L('মুক্ত ঘোরাঘুরি: সাইড মিশন, কিসসা আর অধ্যায় বাছাই খোলা।', 'Free roam: side missions, stories and chapter select are open.'), 5);
  }

  objectiveChanged(o: Objective | null, ch: Chapter | null): void {
    if (!o || !ch) {
      this.ui.objective(BRAND.name, 8, L('মুক্ত ঘোরাঘুরি: নীল চিহ্নে সাইড মিশন, হারিকেনে গ্রামের কিসসা। বিরতি মেনু থেকে অধ্যায় আবার খেলো।', 'Free roam: blue markers are side missions, lanterns hold village stories. Replay chapters from the pause menu.'));
      this.markers([]);
      return;
    }
    this.ui.objective(`${L('অধ্যায়', 'Chapter')} ${num(ch.n)} · ${tr(ch.title)}`, ch.n, tr(o.text));
    audio.sfx('click');
  }

  progress(done: number, total: number): void {
    this.ui.progress(done, total);
  }

  // ───────── ambience: smoke, fireflies, villager barks ─────────
  private ambT = 0;
  private ambientFx(dt: number, p: Actor): void {
    this.ambT -= dt;
    if (this.ambT > 0) return;
    this.ambT = 0.25;
    for (const s of this.world.smoke) if (s.distanceTo(new THREE.Vector3(p.x, s.y, p.z)) < 60) this.fx.emit('smoke', s.x, s.y, s.z, 1);
    if (this.world.env.night > 0.6 && this.world.env.rain < 0.2) this.fx.emit('firefly', p.x + (Math.random() - 0.5) * 30, p.y + 0.5 + Math.random() * 2, p.z + (Math.random() - 0.5) * 30, 2);
    if (this.world.env.rain > 0.4) this.fx.emit('splash', p.x + (Math.random() - 0.5) * 12, groundAt(p.x, p.z) + 0.05, p.z + (Math.random() - 0.5) * 12, this.quality.rainSplash ? (this.quality.name === 'high' ? 7 : 4) : 1, 0.3);
    this.reactT -= 0.25;
    if (this.reactT < 0 && this.busy === 0) {
      this.reactT = 14 + Math.random() * 16;
      const near = this.pop.ambient.find((a) => a.distTo(p) < 7 && a.root.visible);
      if (near) {
        const pool = this.state.season === 'borsha' && this.world.env.rain > 0.3 ? ['r_rain'] : this.state.chapter >= 6 ? ['r_road', 'r_hello', 'r_wow'] : ['r_hello', 'r_vote', 'r_kid', 'r_wow'];
        void audio.voice(pool[Math.floor(Math.random() * pool.length)], { interrupt: false, vol: 0.7 });
        near.anim.pose = 'wave';
        near.faceTo(p);
      }
    }
    if (inRiver(p.x, p.z, 3) && Math.random() < 0.05) this.fx.emit('splash', p.x, -0.6, p.z, 2);
  }

  // ───────── test hooks ─────────
  private exposeDebug(): void {
    const w = window as unknown as Record<string, unknown>;
    w.__game = {
      game: this,
      state: () => this.state,
      objective: () => this.director?.objective?.id ?? null,
      chapter: () => this.state.chapter,
      phase: () => this.director?.phase,
      complete: () => this.director.forceComplete(),
      started: () => this.started,
      busy: () => this.busy,
      fps: () => this.fps,
      info: () => ({ calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, quality: this.quality.name, aa: this.aaMode, msaa: (this.composer?.readBuffer as THREE.WebGLRenderTarget | undefined)?.samples ?? 0, dpr: this.renderer.getPixelRatio(), adaptive: this.adaptive, shadowMap: this.world.env.sun.shadow.mapSize.x, actors: this.pop.all.length, particles: this.fx.count, colliders: this.world.stats.colliders, trees: this.world.stats.trees }),
      player: () => ({ x: this.player().x, z: this.player().z, active: this.state.active, vehicle: this.playerVehicle?.type ?? null }),
      teleport: (x: number, z: number) => this.teleport([x, z]),
      // debug-only capture helpers (no gameplay effect)
      shot: (p: [number, number, number], l: [number, number, number]) => {
        const c = this.cam as unknown as { look: THREE.Vector3 };
        this.cam.cine(new THREE.Vector3(...p), new THREE.Vector3(...l));
        this.cam.cam.position.set(...p);
        c.look.set(...l);
        this.cam.cam.lookAt(...l);
      },
      cast: (id: string, x: number, z: number, yaw: number) => this.pop.cast.get(id as never)?.place(x, z, yaw),
      actorPos: (id: string) => {
        const a = this.pop.cast.get(id as never);
        return a ? { x: a.x, y: a.y, z: a.z, yaw: a.yaw } : null;
      },
      ground: (x: number, z: number) => groundAt(x, z),
    };
  }
}

/** Short vibration on phones that support it (5D feedback); silent elsewhere. */
export function haptic(ms: number | number[]): void {
  if (!hapticsOn) return;
  try {
    (navigator as Navigator & { vibrate?: (p: number | number[]) => boolean }).vibrate?.(ms);
  } catch {
    /* not supported */
  }
}
let hapticsOn = true;
export function setHaptics(on: boolean): void {
  hapticsOn = on;
}

function fxLabel(fx: { astha?: number; sotota?: number; taka?: number; bhoy?: number } | undefined): string | undefined {
  if (!fx) return undefined;
  const parts: string[] = [];
  const sign = (v: number) => (v > 0 ? '+' : '−');
  if (fx.astha) parts.push(`${L('আস্থা', 'trust')} ${sign(fx.astha)}`);
  if (fx.sotota) parts.push(`${L('সততা', 'honesty')} ${sign(fx.sotota)}`);
  if (fx.taka) parts.push(`${L('টাকা', 'money')} ${sign(fx.taka)}`);
  if (fx.bhoy) parts.push(`${L('ভয়', 'fear')} ${sign(fx.bhoy)}`);
  return parts.join(' · ');
}
