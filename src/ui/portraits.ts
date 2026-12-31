// Renders head-and-shoulders portraits of the cast once at boot, for dialogue and the switch wheel.
import * as THREE from 'three';
import { buildCharacter, PRESETS, randomVillager, animate } from '../entities/humanoid';

export function renderPortraits(renderer: THREE.WebGLRenderer): Record<string, string> {
  const out: Record<string, string> = {};
  const size = 320; // 64 css px at up to 3x dpr, with room to scale down crisply
  const rt = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace, samples: Math.min(4, renderer.capabilities.maxSamples) });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x24362e);
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x334433, 1.6));
  const key = new THREE.DirectionalLight(0xffe2b8, 2.6);
  key.position.set(1.5, 2.5, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x88bbff, 1.4);
  rim.position.set(-2, 2, -2);
  scene.add(rim);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 10);
  const prevTarget = renderer.getRenderTarget();
  const prevTone = renderer.toneMapping;
  const pixels = new Uint8Array(size * size * 4);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const ids = [...Object.keys(PRESETS).filter((k) => k !== 'goon' && k !== 'constable'), 'woman'];
  const bgs: Record<string, number> = { rahim: 0x1e5631, sumon: 0x1d3557, mitu: 0x7a1f4f, kalu: 0x3a1a1a, oc: 0x2a3a5a, murobbi: 0x3a4a2a };
  for (const id of ids) {
    const spec = id === 'woman' ? randomVillager(() => 0.1) : PRESETS[id];
    const rig = buildCharacter(spec);
    animate(rig, { pose: 'idle', t: 0, phase: 0, speed: 0, blend: 1 }, 1, 0);
    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    scene.background = new THREE.Color(bgs[id] ?? 0x24362e);
    const hy = rig.height * 0.93;
    cam.position.set(0.35, hy + 0.05, 1.25);
    cam.lookAt(0, hy - 0.05, 0);
    renderer.setRenderTarget(rt);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, pixels);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      const src = (size - 1 - y) * size * 4;
      img.data.set(pixels.subarray(src, src + size * 4), y * size * 4);
    }
    ctx.putImageData(img, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    out[id] = canvas.toDataURL('image/png');
    scene.remove(rig.root);
    rig.mesh.geometry.dispose();
    rig.material.dispose();
  }
  renderer.setRenderTarget(prevTarget);
  renderer.toneMapping = prevTone;
  rt.dispose();
  return out;
}
