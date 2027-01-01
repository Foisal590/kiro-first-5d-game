// Unified input: keyboard + mouse + touch all emit the same intents.
export type Action =
  | 'punch' | 'push' | 'lathi' | 'interact' | 'vehicle' | 'switch' | 'jump' | 'pause' | 'horn' | 'meme' | 'map'
  | 'choice1' | 'choice2' | 'choice3' | 'skip';

const KEYMAP: Record<string, Action> = {
  KeyJ: 'punch', KeyK: 'push', KeyL: 'lathi', KeyE: 'interact', KeyF: 'vehicle', Tab: 'switch', Space: 'jump',
  Escape: 'pause', KeyP: 'pause', KeyH: 'horn', KeyM: 'meme', KeyN: 'map', Digit1: 'choice1', Digit2: 'choice2', Digit3: 'choice3',
  Enter: 'skip',
};

export class Input {
  private keys = new Set<string>();
  /** press time and the frame it arrived in */
  private pressed = new Map<Action, { t: number; f: number }>();
  private frame = 0;
  lookX = 0;
  lookY = 0;
  touchMove = { x: 0, y: 0, active: false };
  touchRun = false;
  touchCrouch = false;
  pointerLocked = false;
  enabled = true;
  sensitivity = 1;
  invertY = false;
  isTouch = false;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;

  constructor(canvas: HTMLElement) {
    this.isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      this.keys.add(e.code);
      const a = KEYMAP[e.code];
      if (a && !e.repeat) this.press(a);
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => document.hidden && this.reset());

    canvas.addEventListener('mousedown', (e) => {
      if (this.isTouch) return;
      if (e.button === 0 && this.pointerLocked) this.press('punch');
      if (e.button === 2 && this.pointerLocked) this.press('push');
      if (!this.pointerLocked && this.enabled) canvas.requestPointerLock?.();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => (this.pointerLocked = document.pointerLockElement === canvas));
    window.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        this.lookX += e.movementX * 0.0024 * this.sensitivity;
        this.lookY += e.movementY * 0.0024 * this.sensitivity * (this.invertY ? -1 : 1);
      }
    });
    canvas.addEventListener('wheel', (e) => (this.zoom += Math.sign(e.deltaY) * 0.8), { passive: true });

    // Touch camera drag on the canvas (right half or anywhere not covered by controls).
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerType === 'mouse') return;
      this.lookX += (e.clientX - this.lastX) * 0.006 * this.sensitivity;
      this.lookY += (e.clientY - this.lastY) * 0.006 * this.sensitivity * (this.invertY ? -1 : 1);
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    const end = () => (this.dragging = false);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('lostpointercapture', end);
  }

  zoom = 0;

  press(a: Action): void {
    this.pressed.set(a, { t: performance.now(), f: this.frame });
  }

  /** Call once at the start of every rendered frame. */
  nextFrame(): void {
    this.frame++;
  }

  /** A press goes stale after 350 ms, but only once a full update has seen it, so slow frames never eat keys. */
  private fresh(p: { t: number; f: number }): boolean {
    return performance.now() - p.t < 350 || this.frame - p.f <= 1;
  }

  down(code: string): boolean {
    return this.keys.has(code);
  }

  /** True once per press. */
  consume(a: Action): boolean {
    if (!this.enabled && a !== 'pause' && a !== 'skip' && !a.startsWith('choice')) return false;
    const p = this.pressed.get(a);
    if (p === undefined) return false;
    this.pressed.delete(a);
    // stale presses (nobody consumed them) expire so they can't fire later by surprise
    return this.fresh(p);
  }

  peek(a: Action): boolean {
    const p = this.pressed.get(a);
    return p !== undefined && this.fresh(p);
  }

  /** Movement vector in camera space: x right, y forward. */
  move(): { x: number; y: number; run: boolean; crouch: boolean } {
    if (!this.enabled) return { x: 0, y: 0, run: false, crouch: false };
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.touchMove.active) {
      x = this.touchMove.x;
      y = this.touchMove.y;
    }
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    const run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchRun || (this.touchMove.active && l > 0.92);
    const crouch = this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.touchCrouch;
    return { x, y, run, crouch };
  }

  takeLook(): { x: number; y: number } {
    const r = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return r;
  }

  clearPressed(): void {
    this.pressed.clear();
  }

  reset(): void {
    this.keys.clear();
    this.pressed.clear();
    this.touchMove.active = false;
    this.touchMove.x = this.touchMove.y = 0;
    this.touchRun = false;
    this.dragging = false;
  }
}
