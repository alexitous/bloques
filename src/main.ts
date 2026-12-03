import * as THREE from 'three';
import './style.css';
import { B, BLOCKS, FRONT, HOTBAR_DEFAULT, KIND, Kind, SHADOW, SOLID, TILES } from './blocks';
import { CS, H, SEA, World, ckey } from './world';
import { meshChunk, type MeshPart } from './mesher';
import { EYE, Player, raycast, type Hit } from './player';
import { blockIcon, buildAtlas } from './textures';
import { buildCracks, buildItemAtlas, hudIcon, itemIcon } from './itemart';
import { I, breakTime, harvestDrops, isBlockItem, itemDef, itemName } from './items';
import { Furnace, Inventory, mk, wear, type Container, type Slot, type Stack } from './inventory';
import { Stats } from './survival';
import { MobManager, type Mob } from './mobs';
import { Drops } from './drops';
import { ItemMeshes } from './itemmesh';
import { InventoryUI } from './ui';
import { Sfx } from './sfx';
import { TouchControls } from './touch';
import { Simplex } from './noise';
import { AIDriver } from './rl/driver';
import { BuildDriver, BUILD_DIMS } from './rl/builddriver';
import { mansion } from './rl/mansion';
import { Policy } from './rl/policy';

declare const __BUILD__: string;

const qs = new URLSearchParams(location.search);
const CAPTURE = qs.has('capture');
const MANSION = qs.has('mansion');
const AI = qs.has('ia') || MANSION;
const TOUCH = qs.has('touch') || (!qs.has('desktop') && matchMedia('(pointer: coarse)').matches);
const SAVE_KEY = 'bloques-save-v1';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
if (TOUCH) document.body.classList.add('touch');
const lin = (v: number) => Math.pow(v, 2.2);

// ---------- guardado ----------
type Mode = 'survival' | 'creative';
type Difficulty = 'normal' | 'peaceful';
interface Save {
  v: 2; seed: number; mode: Mode; difficulty: Difficulty; edits: Record<string, number[]>;
  facing?: Record<string, number>; containers?: Record<string, { type: string; data: unknown }>;
  player?: { p: number[]; yaw: number; pitch: number; flying: boolean };
  inv?: Slot[]; sel?: number; stats?: Partial<Stats>; spawn?: number[];
  time?: number; rd?: number; sens?: number; sound?: boolean;
}
function loadSave(): Save | null {
  if (CAPTURE) return null;
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!s) return null;
    if (s.v === 1) {   // mundos de la primera versión: eran creativos
      return { ...s, v: 2, mode: 'creative', difficulty: 'normal', inv: (s.hotbar ?? HOTBAR_DEFAULT).map((id: number) => mk(id)) };
    }
    return s.v === 2 ? s : null;
  } catch { return null; }
}
let save = AI ? null : loadSave();
let seed = save?.seed ?? Math.floor(Math.random() * 2 ** 31);
if (qs.has('seed')) { const s = Number(qs.get('seed')); if (save && save.seed !== s) save = null; seed = s; }
let mode: Mode = MANSION ? 'creative' : AI ? 'survival' : (qs.get('mode') as Mode) || save?.mode || 'survival';
let difficulty: Difficulty = AI ? 'peaceful' : save?.difficulty || 'normal';
const survival = () => mode === 'survival';
const world = new World(seed);
world.importEdits(save?.edits);
for (const k in save?.facing ?? {}) world.facing.set(k, save!.facing![k]);
const containers = new Map<string, Container>();
for (const k in save?.containers ?? {}) {
  const c = save!.containers![k];
  if (c.type === 'furnace') containers.set(k, { type: 'furnace', f: Furnace.from(c.data as Partial<Furnace>) });
  else containers.set(k, { type: 'chest', slots: c.data as Slot[] });
}
const settings = {
  rd: Number(qs.get('rd')) || save?.rd || (TOUCH ? 4 : 7),
  sens: save?.sens ?? 1,
  sound: save?.sound ?? true,
};

// ---------- render ----------
const canvas = $<HTMLCanvasElement>('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: CAPTURE });
renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.5 : 2));
renderer.autoClear = false;
renderer.info.autoReset = false;
const scene = new THREE.Scene();
const fog = new THREE.Fog(0x87b8ff, 40, 100);
scene.fog = fog;
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 1500);
camera.rotation.order = 'YXZ';
const handScene = new THREE.Scene();
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const atlas = buildAtlas();
const nearest = (t: THREE.Texture) => { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t; };
const tex = nearest(new THREE.CanvasTexture(atlas.canvas));
const itemCanvas = buildItemAtlas();
const itemTex = nearest(new THREE.CanvasTexture(itemCanvas));

// Luz: canal R = cielo (escalado por el día), canal G = antorchas (cálida, constante)
const uDay = { value: 1 };
function lightPatch<T extends THREE.MeshBasicMaterial>(m: T): T {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDay = uDay;
    sh.fragmentShader = 'uniform float uDay;\n' + sh.fragmentShader.replace('#include <color_fragment>',
      '#if defined( USE_COLOR )\n  diffuseColor.rgb *= max(vec3(vColor.r * uDay), vColor.g * vec3(1.05, 0.82, 0.55));\n#endif');
  };
  m.customProgramCacheKey = () => 'blocklight';
  return m;
}
const matOpaque = lightPatch(new THREE.MeshBasicMaterial({ map: tex, vertexColors: true }));
const matCutout = lightPatch(new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.5 }));
const matWater = lightPatch(new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide }));

// ---------- chunks ----------
const chunkMeshes = new Map<string, THREE.Mesh[]>();
function geom(p: MeshPart) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(p.col, 3));
  g.setIndex(new THREE.BufferAttribute(p.index, 1));
  g.computeBoundingSphere();
  return g;
}
function dropMesh(k: string) {
  const l = chunkMeshes.get(k);
  if (!l) return;
  for (const m of l) { scene.remove(m); m.geometry.dispose(); }
  chunkMeshes.delete(k);
}
function neighborsReady(cx: number, cz: number) {
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!world.chunks.has(ckey(cx + dx, cz + dz))) return false;
  return true;
}
function buildMesh(cx: number, cz: number): boolean {
  if (!neighborsReady(cx, cz)) return false;
  const k = ckey(cx, cz);
  const md = meshChunk(world, cx, cz);
  dropMesh(k);
  const list: THREE.Mesh[] = [];
  ([[md.opaque, matOpaque, 0], [md.cutout, matCutout, 0], [md.water, matWater, 1]] as const).forEach(([part, mat, order]) => {
    if (!part.index.length) return;
    const m = new THREE.Mesh(geom(part), mat);
    m.position.set(cx * CS, 0, cz * CS);
    m.matrixAutoUpdate = false; m.updateMatrix();
    m.renderOrder = order;
    scene.add(m); list.push(m);
  });
  chunkMeshes.set(k, list);
  return true;
}

let offsets: [number, number][] = [];
function computeOffsets() {
  const R = settings.rd + 1;
  offsets = [];
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dz * dz <= (R + 0.5) ** 2) offsets.push([dx, dz]);
  offsets.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]);
}
computeOffsets();

function updateChunks(budgetMs: number) {
  const pcx = Math.floor(player.p[0] / CS), pcz = Math.floor(player.p[2] / CS);
  const R = settings.rd;
  for (const k of world.dirty) {
    if (chunkMeshes.has(k)) { const [cx, cz] = k.split(',').map(Number); buildMesh(cx, cz); }
  }
  world.dirty.clear();
  for (const k of chunkMeshes.keys()) {
    const [cx, cz] = k.split(',').map(Number);
    if ((cx - pcx) ** 2 + (cz - pcz) ** 2 > (R + 2) ** 2) dropMesh(k);
  }
  if (world.chunks.size > offsets.length * 1.5) {
    for (const [k, ch] of world.chunks) if ((ch.cx - pcx) ** 2 + (ch.cz - pcz) ** 2 > (R + 4) ** 2 && !chunkMeshes.has(k)) { world.chunks.delete(k); world.forget(); }
  }
  const t0 = performance.now();
  for (const [dx, dz] of offsets) {
    if (performance.now() - t0 > budgetMs) return;
    const cx = pcx + dx, cz = pcz + dz;
    const inMesh = dx * dx + dz * dz <= (R + 0.5) ** 2;
    if (!world.chunks.has(ckey(cx, cz))) world.generate(cx, cz);
    if (inMesh && !chunkMeshes.has(ckey(cx, cz))) {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!world.chunks.has(ckey(cx + a, cz + b))) world.generate(cx + a, cz + b);
      buildMesh(cx, cz);
    }
  }
}

// ---------- jugador ----------
const player = new Player();
player.autoJump = TOUCH;
const stats = new Stats();
if (save?.stats) Object.assign(stats, save.stats);
let spawnPoint: number[] = save?.spawn ?? [];
function findSpawn(ox = 0, oz = 0): number[] {
  for (let r = 0; r < (AI ? 2000 : 400); r += AI && r > 360 ? 40 : 8) {
    for (let a = 0; a < 8; a++) {
      const x = ox + Math.round(Math.cos(a * Math.PI / 4) * r), z = oz + Math.round(Math.sin(a * Math.PI / 4) * r);
      const c = world.column(x, z);
      if (c.h > SEA + 1 && c.h < 80 && (!AI || c.biome === (MANSION ? 1 : 5) || r > 360)) {
        if (!world.chunks.has(ckey(x >> 4, z >> 4))) world.generate(x >> 4, z >> 4);
        const top = world.getBlock(x, c.h, z);
        if (world.surface(x, z) === c.h && (top === B.GRASS || top === B.SAND)) return [x + 0.5, c.h, z + 0.5];
      }
      if (r === 0) break;
    }
  }
  return [0.5, 80, 0.5];
}
function placeOnGround(x: number, z: number) {
  const cx = Math.floor(x / CS), cz = Math.floor(z / CS);
  if (!world.chunks.has(ckey(cx, cz))) world.generate(cx, cz);
  player.p = [x, world.surface(Math.floor(x), Math.floor(z)) + 1.01, z];
  player.v = [0, 0, 0];
  player.landed = 0;
}
if (!spawnPoint.length) spawnPoint = findSpawn();
if (save?.player) {
  player.p = save.player.p.slice(); player.yaw = save.player.yaw; player.pitch = save.player.pitch; player.flying = save.player.flying && !survival();
} else {
  placeOnGround(spawnPoint[0], spawnPoint[2]);
  player.yaw = Math.PI * 0.75;
}

// ---------- cielo ----------
const DAY_LEN = 1200;
let dayTime = MANSION ? 0.15 : save?.time ?? 0.08;
const sunMat = new THREE.MeshBasicMaterial({ map: squareTex('#fff7c2', '#ffe680'), fog: false, transparent: true, depthWrite: false });
const moonMat = new THREE.MeshBasicMaterial({ map: squareTex('#e8ecf5', '#b9c0d0'), fog: false, transparent: true, depthWrite: false });
const sun = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), sunMat);
const moon = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), moonMat);
sun.renderOrder = moon.renderOrder = -2;
scene.add(sun, moon);
function squareTex(a: string, b: string) {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d')!;
  g.fillStyle = b; g.fillRect(2, 2, 12, 12);
  g.fillStyle = a; g.fillRect(4, 4, 8, 8);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const starGeo = new THREE.BufferGeometry();
{
  const a: number[] = [];
  for (let i = 0; i < 900; i++) {
    const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    a.push(r * Math.cos(th) * 500, Math.abs(u) * 500, r * Math.sin(th) * 500);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
}
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false });
const stars = new THREE.Points(starGeo, starMat);
stars.renderOrder = -3;
scene.add(stars);

const cloudCanvas = document.createElement('canvas');
cloudCanvas.width = cloudCanvas.height = 64;
{
  const g = cloudCanvas.getContext('2d')!, n = new Simplex(seed + 99);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const v = n.noise2(x * 0.16, y * 0.16) * 0.7 + n.noise2(x * 0.4, y * 0.4) * 0.3;
    if (v > 0.25) { g.fillStyle = '#fff'; g.fillRect(x, y, 1, 1); }
  }
}
const cloudTex = new THREE.CanvasTexture(cloudCanvas);
cloudTex.magFilter = THREE.NearestFilter; cloudTex.minFilter = THREE.NearestFilter; cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
const CLOUD_SPAN = 64 * 12;
const cloudMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { map: { value: cloudTex }, offset: { value: new THREE.Vector2() }, color: { value: new THREE.Color(1, 1, 1) }, cam: { value: new THREE.Vector3() } },
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform sampler2D map; uniform vec2 offset; uniform vec3 color; uniform vec3 cam; varying vec3 vW;
    void main(){ vec4 t = texture2D(map, vW.xz / ${CLOUD_SPAN.toFixed(1)} + offset); if (t.r < 0.5) discard;
      float d = length(vW.xz - cam.xz); float a = 0.82 * (1.0 - smoothstep(250.0, 620.0, d)); if (a < 0.01) discard;
      gl_FragColor = vec4(color, a); }`,
});
const clouds = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), cloudMat);
clouds.rotation.x = -Math.PI / 2;
clouds.position.y = 112;
clouds.renderOrder = -1;
scene.add(clouds);

const C_DAY = new THREE.Color('#8ab8ff'), C_NIGHT = new THREE.Color('#070b1c'), C_SUNSET = new THREE.Color('#f39a5a'), C_WATER = new THREE.Color('#13307a');
const skyColor = new THREE.Color();
let brightness = 1, daylight = 1;

/** Luz (lineal) para entidades en un punto: cielo según profundidad bajo techo + antorchas cercanas. */
function entityLight(x: number, y: number, z: number): number {
  const ex = Math.floor(x), ey = Math.floor(y), ez = Math.floor(z);
  let depth = 0;
  for (let yy = H - 1; yy > ey; yy--) if (SHADOW[world.getBlock(ex, yy, ez)]) { depth = yy - ey; break; }
  const sky = (depth ? Math.max(0.3, 0.66 - depth * 0.03) : 1) * brightness;
  const bl = world.blockLightAt(x, y, z), blk = bl > 0 ? Math.pow(0.82, 15 - bl) : 0;
  return lin(Math.max(sky, blk));
}

function updateSky(time: number) {
  const a = dayTime * Math.PI * 2, sy = Math.sin(a), sx = Math.cos(a);
  const day = THREE.MathUtils.smoothstep(sy, -0.2, 0.25);
  daylight = day;
  skyColor.copy(C_NIGHT).lerp(C_DAY, day);
  const dusk = Math.max(0, 1 - Math.abs(sy) / 0.28);
  skyColor.lerp(C_SUNSET, dusk * 0.45);
  brightness = 0.3 + 0.7 * day;
  uDay.value = lin(brightness);
  const hl = entityLight(player.p[0], player.p[1] + EYE, player.p[2]);
  for (const m of [handBlockMat, handSpriteMat]) m.color.setScalar(hl);
  for (const m of [itemMeshes.blockMat, itemMeshes.spriteMat]) m.color.setScalar(uDay.value);
  const under = player.eyeInWater;
  if (under) {
    scene.background = C_WATER.clone().multiplyScalar(0.3 + 0.7 * day);
    fog.color.copy(scene.background as THREE.Color); fog.near = 0.5; fog.far = 14;
  } else {
    scene.background = skyColor;
    fog.color.copy(skyColor);
    fog.near = settings.rd * CS * 0.55; fog.far = settings.rd * CS * 0.95;
  }
  $('water-tint').style.display = under ? 'block' : 'none';
  const cp = camera.position;
  const dir = new THREE.Vector3(sx, sy, 0.25).normalize();
  sun.position.copy(cp).addScaledVector(dir, 400); sun.lookAt(cp);
  moon.position.copy(cp).addScaledVector(dir, -400); moon.lookAt(cp);
  stars.position.copy(cp);
  starMat.opacity = Math.max(0, 1 - day * 1.6);
  stars.rotation.z = a;
  clouds.position.x = cp.x; clouds.position.z = cp.z;
  cloudMat.uniforms.offset.value.set(time * 0.0016, 0);
  cloudMat.uniforms.cam.value.copy(cp);
  (cloudMat.uniforms.color.value as THREE.Color).setScalar(0.25 + 0.75 * day);
}

// ---------- objeto en la mano ----------
const itemMeshes = new ItemMeshes(tex, itemTex, itemCanvas);
const handBlockMat = itemMeshes.blockMat.clone();
const handSpriteMat = itemMeshes.spriteMat.clone();
const armGeo = (() => {
  const g = new THREE.BoxGeometry(0.4, 0.4, 1.3);
  g.translate(0, 0, 0.3);
  const c = new THREE.Color('#c8996e'), col: number[] = [];
  for (let i = 0; i < 24; i++) { const s = [0.8, 0.8, 1, 0.55, 0.9, 0.9][Math.floor(i / 4)] ** 2.2; col.push(c.r * s, c.g * s, c.b * s); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
})();
const armMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const hand = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(armGeo, armMat);
handScene.add(hand);
let handId = -1, swing = 0, eating: { t: number; slot: number } | null = null;
function setHand(id: number) {
  if (id === handId) return;
  handId = id;
  if (!id) { hand.geometry = armGeo; hand.material = armMat; return; }
  hand.geometry = itemMeshes.geometry(id);
  hand.material = isBlockItem(id) ? handBlockMat : handSpriteMat;
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3();
function updateHand(dt: number) {
  swing = Math.max(0, swing - dt * 5);
  const s = Math.sin(swing * Math.PI);
  const bob = player.onGround ? Math.sin(player.walked * 2.2) * 0.025 : 0;
  const eat = eating ? Math.sin(eating.t * 25) * 0.04 : 0;
  const flat = handId > 0 && itemMeshes.flat(handId);
  if (!handId) {
    _v.set(0.55 - s * 0.1, -0.55 - s * 0.15 + bob, -0.6 + s * 0.2).applyQuaternion(camera.quaternion);
    _e.set(-0.1 - s * 0.8, 0.2, 0);
  } else if (eating) {
    _v.set(0.15, -0.35 + eat, -0.65).applyQuaternion(camera.quaternion);
    _e.set(-0.2, 0.3, 0);
  } else {
    _v.set(0.62 - s * 0.15, -0.58 - s * 0.12 + bob, -0.95 + s * 0.12).applyQuaternion(camera.quaternion);
    _e.set(flat ? -0.1 - s * 0.9 : -0.25 - s * 0.6, flat ? -0.35 : 0.75 + s * 0.2, flat ? 0.4 : 0.05);
  }
  hand.position.copy(camera.position).add(_v);
  _q.setFromEuler(_e);
  hand.quaternion.copy(camera.quaternion).multiply(_q);
  hand.scale.setScalar(!handId ? 0.42 : flat ? 0.62 : 0.42);
  armMat.color.setScalar(entityLight(player.p[0], player.p[1] + EYE, player.p[2]));
}

// ---------- selección, grietas, partículas ----------
const highlight = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.65 }));
highlight.visible = false;
scene.add(highlight);
let target: Hit | null = null;
let targetMob: Mob | null = null;

const crackCanvas = buildCracks();
const crackTex = nearest(new THREE.CanvasTexture(crackCanvas));
crackTex.repeat.set(0.1, 1);
const crack = new THREE.Mesh(new THREE.BoxGeometry(1.006, 1.006, 1.006), new THREE.MeshBasicMaterial({
  map: crackTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
}));
crack.visible = false;
scene.add(crack);

interface Particle { m: THREE.Mesh; v: THREE.Vector3; life: number }
const particles: Particle[] = [];
const pGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
const pMats = new Map<string, THREE.MeshBasicMaterial>();
function particleMat(key: string, r: number, g: number, b: number) {
  let m = pMats.get(key);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear() }); pMats.set(key, m); }
  return m;
}
function burst(id: number, x: number, y: number, z: number, n = 14) {
  const c = atlas.avg[TILES[id]?.[2] ?? 0];
  const m = particleMat('b' + id, c[0], c[1], c[2]);
  for (let i = 0; i < n; i++) {
    const mesh = new THREE.Mesh(pGeo, m);
    mesh.position.set(x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6);
    scene.add(mesh);
    particles.push({ m: mesh, v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4 + 1, (Math.random() - 0.5) * 4), life: 0.5 + Math.random() * 0.4 });
  }
}
function poof(x: number, y: number, z: number) {
  const m = particleMat('poof', 235, 235, 235);
  for (let i = 0; i < 16; i++) {
    const mesh = new THREE.Mesh(pGeo, m);
    mesh.position.set(x + (Math.random() - 0.5) * 0.8, y + Math.random() * 0.8, z + (Math.random() - 0.5) * 0.8);
    scene.add(mesh);
    particles.push({ m: mesh, v: new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 2 + 2, (Math.random() - 0.5) * 2), life: 0.6 + Math.random() * 0.3 });
  }
}
function updateParticles(dt: number) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt; p.v.y -= 18 * dt;
    p.m.position.addScaledVector(p.v, dt);
    const b = world.getBlock(p.m.position.x, p.m.position.y, p.m.position.z);
    if (SOLID[b]) { p.m.position.addScaledVector(p.v, -dt); p.v.set(0, 0, 0); }
    p.m.scale.setScalar(Math.max(0.1, Math.min(1, p.life * 2)));
    if (p.life <= 0) { scene.remove(p.m); particles.splice(i, 1); }
  }
}

// ---------- inventario, objetos y criaturas ----------
const sfx = new Sfx();
sfx.muted = !settings.sound;
const inv = new Inventory();
if (save?.inv) save.inv.forEach((s, i) => { if (i < 36) inv.slots[i] = s ? mk(s.id, s.n, s.dmg ?? 0) : null; });
else if (mode === 'creative') HOTBAR_DEFAULT.forEach((id, i) => (inv.slots[i] = mk(id)));
let sel = save?.sel ?? 0;
let dirtySave = false;
const heldSlot = () => inv.slots[sel];
const heldId = () => inv.slots[sel]?.id ?? 0;

const drops = new Drops(scene, itemMeshes);
const mobs = new MobManager(scene, world);
function dropStack(st: Stack, x: number, y: number, z: number, v?: number[], delay?: number) { drops.spawn(st, x, y, z, v, delay); }

const icons = new Map<number, string>();
const icon = (id: number) => {
  let s = icons.get(id);
  if (!s) { s = isBlockItem(id) ? blockIcon(atlas.canvas, id) : itemIcon(itemCanvas, id); icons.set(id, s); }
  return s;
};
let toastTimer = 0;
function showToast(t: string) {
  const el = $('toast'); el.textContent = t; el.style.opacity = '1';
  ((window as any).__toasts ??= []).push(t);   // para las pruebas automáticas
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (el.style.opacity = '0'), 1500);
}
function slotInner(s: Slot) {
  if (!s) return '';
  const d = itemDef(s.id);
  let dur = '';
  if (d.durability && s.dmg > 0) {
    const f = Math.max(0, 1 - s.dmg / d.durability);
    dur = `<span class="dur"><i style="width:${(f * 100).toFixed(0)}%;background:hsl(${(f * 120).toFixed(0)},90%,45%)"></i></span>`;
  }
  const cnt = s.n > 1 && survival() ? `<span class="cnt">${s.n}</span>` : '';
  return `<img src="${icon(s.id)}" alt="">${cnt}${dur}`;
}
let hotbarSig = '';
function renderHotbar(force = false) {
  const sig = sel + '|' + mode + '|' + inv.slots.slice(0, 9).map((s) => (s ? `${s.id}:${s.n}:${s.dmg}` : '-')).join(',');
  if (!force && sig === hotbarSig) return;
  hotbarSig = sig;
  const hb = $('hotbar');
  hb.innerHTML = '';
  for (let i = 0; i < 9; i++) {
    const s = document.createElement('div');
    s.className = 'slot' + (i === sel ? ' sel' : '');
    s.innerHTML = `<span class="num">${i + 1}</span>` + slotInner(inv.slots[i]);
    s.addEventListener('pointerdown', (e) => { e.stopPropagation(); selectSlot(i); });
    s.addEventListener('touchstart', (e) => { e.stopPropagation(); e.preventDefault(); selectSlot(i); }, { passive: false });
    hb.appendChild(s);
  }
  setHand(heldId());
  dirtySave = true;
}
function selectSlot(i: number) {
  sel = (i + 9) % 9;
  eating = null;
  renderHotbar();
  const id = heldId();
  if (id) showToast(itemName(id));
}

// HUD de vida / hambre / aire
const HUD = {
  heart: [hudIcon('heart', 0), hudIcon('heart', 1), hudIcon('heart', 2)],
  food: [hudIcon('food', 0), hudIcon('food', 1), hudIcon('food', 2)],
  bubble: [hudIcon('bubble', 0), hudIcon('bubble', 1), hudIcon('bubble', 2)],
};
let hudSig = '';
function renderHud() {
  document.body.classList.toggle('creative', !survival());
  const air = player.eyeInWater || stats.air < 15 ? Math.ceil((stats.air / 15) * 20) : -1;
  const sig = `${stats.health}|${stats.food}|${air}`;
  if (sig === hudSig) return;
  hudSig = sig;
  const row = (v: number, imgs: string[], hideEmpty = false) => {
    let h = '';
    for (let i = 0; i < 10; i++) {
      const f = v >= (i + 1) * 2 ? 2 : v === i * 2 + 1 ? 1 : 0;
      if (hideEmpty && f === 0) continue;
      h += `<img src="${imgs[f]}" alt="">`;
    }
    return h;
  };
  $('hearts').innerHTML = row(stats.health, HUD.heart);
  $('food').innerHTML = row(stats.food, HUD.food);
  $('air').innerHTML = air >= 0 ? row(air, HUD.bubble, true) : '';
}

// ---------- acciones ----------
const posKey = (x: number, y: number, z: number) => `${x},${y},${z}`;
const reach = () => (survival() ? 4.5 : 6);
let mining: { x: number; y: number; z: number; prog: number } | null = null;
let mineFx = 0, attackCD = 0, hurtFlash = 0, dead = false;

/** Desgasta la herramienta en la mano; la rompe si llega al límite. */
function wearHeld(n: number) {
  const s = heldSlot();
  if (!s || !survival() || !itemDef(s.id).durability) return;
  if (wear(s, n)) { inv.slots[sel] = null; sfx.play('tool'); showToast(`¡Se ha roto: ${itemName(s.id)}!`); }
  renderHotbar(true);
}

function removeBlockAt(x: number, y: number, z: number, id: number, withDrops: boolean) {
  const key = posKey(x, y, z);
  const c = containers.get(key);
  if (c) {
    const items = c.type === 'chest' ? c.slots : [c.f.input, c.f.fuel, c.f.output];
    for (const s of items) if (s) dropStack(s, x + 0.5, y + 0.5, z + 0.5);
    containers.delete(key);
  }
  world.facing.delete(key);
  world.setBlock(x, y, z, B.AIR);
  if (withDrops) for (const [did, n] of harvestDrops(id, heldId())) dropStack(mk(did, n), x + 0.5, y + 0.3, z + 0.5);
  // plantas y antorchas que se quedan sin apoyo
  const above = world.getBlock(x, y + 1, z);
  if (KIND[above] === Kind.Cross || KIND[above] === Kind.Torch) {
    world.setBlock(x, y + 1, z, B.AIR);
    if (withDrops) for (const [did, n] of harvestDrops(above, 0)) dropStack(mk(did, n), x + 0.5, y + 1.3, z + 0.5);
  }
  if (y <= SEA) for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]])
    if (world.getBlock(x + dx, y + dy, z + dz) === B.WATER) { world.setBlock(x, y, z, B.WATER); break; }
}

function breakTarget() {
  if (!target) return;
  const { x, y, z, id } = target;
  if (id === B.BEDROCK && (survival() || y === 0)) return;
  removeBlockAt(x, y, z, id, survival());
  burst(id, x, y, z);
  sfx.play('break', id === B.GLASS ? 2 : id === B.LEAVES || id === B.TALLGRASS ? 1.5 : 1);
  swing = 1; dirtySave = true;
  if (survival()) { stats.exhaust(0.005); if (breakTime(id, heldId()) > 0) wearHeld(itemDef(heldId()).tool?.type === 'sword' ? 2 : 1); }
  target = null; mining = null;
}

function attack(mob: Mob) {
  if (attackCD > 0) return;
  attackCD = 0.4;
  const d = itemDef(heldId());
  let dmg = heldId() ? d.damage : 1;
  if (!player.onGround && player.v[1] < 0 && !player.inWater) dmg = Math.ceil(dmg * 1.5);   // crítico
  mob.hurt(dmg, player.p);
  sfx.play('hit'); sfx.play('mob', mob.type === 'pig' ? 1.6 : 0.8);
  swing = 1;
  if (survival()) { stats.exhaust(0.1); if (d.tool) wearHeld(d.tool.type === 'sword' ? 1 : 2); }
}

/** Cara del bloque que mira al jugador (para hornos, cofres y mesas). */
function facingToPlayer(): number {
  const lx = -Math.sin(player.yaw), lz = -Math.cos(player.yaw);
  if (Math.abs(lx) > Math.abs(lz)) return lx > 0 ? 0 : 1;
  return lz > 0 ? 4 : 5;
}

function placeHeld(): boolean {
  const s = heldSlot();
  if (!target || !s || !isBlockItem(s.id)) return false;
  const id = s.id;
  let x = target.x, y = target.y, z = target.z;
  const replaceable = (b: number) => b === B.AIR || b === B.WATER || KIND[b] === Kind.Cross;
  if (!(KIND[target.id] === Kind.Cross && id !== target.id)) { x += target.nx; y += target.ny; z += target.nz; }
  if (y < 0 || y >= H) return false;
  if (!replaceable(world.getBlock(x, y, z))) return false;
  if (SOLID[id] && player.overlaps(x, y, z)) return false;
  if (SOLID[id] && mobs.list.some((m) => m.overlaps(x, y, z))) return false;
  if (KIND[id] === Kind.Cross) { const below = world.getBlock(x, y - 1, z); if (below !== B.GRASS && below !== B.DIRT) return false; }
  if (KIND[id] === Kind.Torch && (target.ny === -1 || !SOLID[world.getBlock(target.x, target.y, target.z)])) return false;
  const key = posKey(x, y, z);
  if (FRONT[id] >= 0) world.facing.set(key, facingToPlayer());
  world.setBlock(x, y, z, id);
  if (id === B.FURNACE) containers.set(key, { type: 'furnace', f: new Furnace() });
  if (id === B.CHEST) containers.set(key, { type: 'chest', slots: new Array(27).fill(null) });
  sfx.play('place');
  swing = 1; dirtySave = true;
  if (survival()) { inv.take(sel, 1); renderHotbar(true); }
  return true;
}

/** Clic derecho / toque: abrir mesa/horno/cofre, comer o poner. */
function useAction() {
  if (dead) return;
  if (target && !player.sneaking) {
    const key = posKey(target.x, target.y, target.z);
    if (target.id === B.CRAFTING_TABLE) return openUI('table');
    if (target.id === B.FURNACE) {
      let c = containers.get(key);
      if (!c || c.type !== 'furnace') { c = { type: 'furnace', f: new Furnace() }; containers.set(key, c); }
      return openUI('furnace', c.f);
    }
    if (target.id === B.CHEST) {
      let c = containers.get(key);
      if (!c || c.type !== 'chest') { c = { type: 'chest', slots: new Array(27).fill(null) }; containers.set(key, c); }
      return openUI('chest', c.slots);
    }
  }
  const id = heldId();
  const food = id ? itemDef(id).food : undefined;
  if (food) {
    if (survival() && stats.food < 20 && !eating) eating = { t: 0, slot: sel };
    return;
  }
  placeHeld();
}

function pickBlock() {
  if (!target || survival()) return;
  const id = target.id;
  const i = inv.slots.slice(0, 9).findIndex((s) => s?.id === id);
  if (i >= 0) selectSlot(i); else { inv.slots[sel] = mk(id); renderHotbar(true); showToast(itemName(id)); }
}

function dropHeld(all: boolean) {
  const s = heldSlot();
  if (!s) return;
  const n = all ? s.n : 1;
  const d = new THREE.Vector3(); camera.getWorldDirection(d);
  dropStack(mk(s.id, n, s.dmg), camera.position.x + d.x * 0.4, camera.position.y - 0.3, camera.position.z + d.z * 0.4, [d.x * 6, d.y * 6 + 2, d.z * 6], 1.5);
  if (survival() || all) inv.take(sel, n);
  renderHotbar(true);
}

function hurtPlayer(dmg: number, from?: number[]) {
  if (!survival() || dead) return;
  if (!stats.damage(dmg)) return;
  sfx.play('hurt');
  hurtFlash = 0.35;
  if (from) {
    const dx = player.p[0] - from[0], dz = player.p[2] - from[2], l = Math.hypot(dx, dz) || 1;
    player.v[0] += (dx / l) * 6; player.v[2] += (dz / l) * 6; player.v[1] = 5;
  }
  if (stats.dead) die();
}

let deathMsg = '';
function die() {
  dead = true;
  for (let i = 0; i < 36; i++) { const s = inv.slots[i]; if (s) dropStack(s, player.p[0], player.p[1] + 1, player.p[2], [(Math.random() - 0.5) * 6, 4, (Math.random() - 0.5) * 6], 2); }
  inv.clear(); renderHotbar(true);
  if (ui.open) ui.hide();
  if (document.pointerLockElement) document.exitPointerLock();
  $('death-msg').textContent = deathMsg || 'Tus objetos se han quedado donde caíste.';
  $('death').classList.remove('hidden');
  dirtySave = true;
  if (AI) setTimeout(respawn, 2500);
}
function respawn() {
  stats.reset(); dead = false; eating = null; mining = null;
  placeOnGround(spawnPoint[0], spawnPoint[2]);
  $('death').classList.add('hidden');
  hudSig = '';
  resume();
}

// ---------- pantallas ----------
const ui = new InventoryUI({
  inv,
  icon,
  drop: (st) => {
    const d = new THREE.Vector3(); camera.getWorldDirection(d);
    dropStack(st, camera.position.x + d.x * 0.4, camera.position.y - 0.3, camera.position.z + d.z * 0.4, [d.x * 5, 2, d.z * 5], 1.5);
  },
  changed: () => { renderHotbar(); dirtySave = true; },
  close: () => closeUI(),
}, $('inv-backdrop'));
function openUI(screen: 'player' | 'table' | 'furnace' | 'chest' | 'creative', ctx?: Furnace | Slot[]) {
  if (dead) return;
  holdBreak = holdUse = false; mining = null;
  ui.show(screen, ctx);
  if (document.pointerLockElement) document.exitPointerLock();
}
function closeUI() { ui.hide(); resume(); }
let paused = true, started = false;
function showMenu() {
  paused = true;
  $('menu').classList.remove('hidden');
  $('play').textContent = started ? 'Volver al juego' : 'Jugar';
  syncModeButtons();
}
function resume() {
  if (dead) return;
  started = true;
  $('menu').classList.add('hidden');
  if (TOUCH || CAPTURE || AI) { paused = false; return; }
  canvas.requestPointerLock?.()?.catch?.(() => {});
}
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) { paused = false; $('menu').classList.add('hidden'); }
  else if (!ui.open && !dead && !CAPTURE) showMenu();
});

function setMode(m: Mode) {
  mode = m;
  if (survival()) player.flying = false;
  renderHotbar(true); hudSig = '';
  syncModeButtons(); dirtySave = true;
}
function syncModeButtons() {
  $('mode-btn').textContent = `Modo: ${survival() ? 'Supervivencia' : 'Creativo'}`;
  $('diff-btn').textContent = `Dificultad: ${difficulty === 'normal' ? 'Normal' : 'Pacífico'}`;
  $('t-fly').style.display = survival() ? 'none' : '';
  $('help').innerHTML = (TOUCH
    ? '<b>Joystick</b>: moverse · <b>Arrastrar</b>: mirar · <b>Toque</b>: usar / poner / comer · <b>Mantener</b>: picar / atacar<br><b>⤒</b>: saltar · <b>▦</b>: inventario y fabricación'
    : '<b>WASD</b>: moverse · <b>Ratón</b>: mirar · <b>Espacio</b>: saltar · <b>Ctrl / doble W</b>: correr · <b>Shift</b>: agacharse<br><b>Clic izq. (mantener)</b>: picar / atacar · <b>Clic der.</b>: poner / usar / comer<br><b>E</b>: inventario y fabricación · <b>1-9 / rueda</b>: elegir · <b>Q</b>: tirar · <b>Esc</b>: pausa')
    + (survival() ? '<br><i>Supervivencia: tala árboles con la mano, haz tablones y una mesa de trabajo (E). Las herramientas pican más rápido; algunas menas necesitan pico de piedra o hierro. De noche salen zombis.</i>'
      : (TOUCH ? '<br><b>✈</b>: volar' : '<br><b>F / doble Espacio</b>: volar · <b>Clic central</b>: copiar bloque'));
}
$('build').textContent = `semilla ${seed} · versión ${__BUILD__}`;
$('mode-btn').addEventListener('click', () => setMode(survival() ? 'creative' : 'survival'));
$('diff-btn').addEventListener('click', () => { difficulty = difficulty === 'normal' ? 'peaceful' : 'normal'; syncModeButtons(); dirtySave = true; });
const rdIn = $<HTMLInputElement>('rd'), sensIn = $<HTMLInputElement>('sens'), soundIn = $<HTMLInputElement>('sound');
rdIn.value = String(settings.rd); sensIn.value = String(settings.sens); soundIn.checked = settings.sound;
const syncLabels = () => { $('rd-val').textContent = `${settings.rd} chunks`; $('sens-val').textContent = settings.sens.toFixed(1); };
syncLabels();
rdIn.addEventListener('input', () => { settings.rd = Number(rdIn.value); computeOffsets(); syncLabels(); dirtySave = true; });
sensIn.addEventListener('input', () => { settings.sens = Number(sensIn.value); syncLabels(); dirtySave = true; });
soundIn.addEventListener('change', () => { settings.sound = soundIn.checked; sfx.muted = !settings.sound; dirtySave = true; });
$('play').addEventListener('click', () => { resume(); if (TOUCH && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); });
$('new-world').addEventListener('click', () => { $('new-row').classList.add('hidden'); $('new-choose').classList.remove('hidden'); });
$('new-cancel').addEventListener('click', () => { $('new-row').classList.remove('hidden'); $('new-choose').classList.add('hidden'); });
for (const m of ['survival', 'creative'] as const) $(`new-${m}`).addEventListener('click', () => {
  saveDisabled = true;
  localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 2, seed: Math.floor(Math.random() * 2 ** 31), mode: m, difficulty, edits: {}, rd: settings.rd, sens: settings.sens, sound: settings.sound }));
  location.href = location.pathname;
});
$('respawn').addEventListener('click', respawn);

// ---------- teclado y ratón ----------
const keys = new Set<string>();
let lastSpace = 0, lastW = 0, sprintLatch = false, showDebug = false;
addEventListener('keydown', (e) => {
  if (e.code === 'F3') { e.preventDefault(); showDebug = !showDebug; $('debug').style.display = showDebug ? 'block' : 'none'; return; }
  if (e.code === 'KeyE' || (e.code === 'Escape' && ui.open)) {
    if (ui.open) closeUI(); else if (!paused && !dead) openUI(survival() ? 'player' : 'creative');
    return;
  }
  if (AI && e.code === 'Escape' && !paused) { showMenu(); return; }
  if (paused || ui.open || dead) return;
  if (!e.repeat) {
    if (e.code === 'Space' && !survival()) { const t = performance.now(); if (t - lastSpace < 280) { player.flying = !player.flying; player.v[1] = 0; } lastSpace = t; }
    if (e.code === 'KeyW') { const t = performance.now(); if (t - lastW < 280) sprintLatch = true; lastW = t; }
    if (e.code === 'KeyF' && !survival()) { player.flying = !player.flying; player.v[1] = 0; }
    if (e.code === 'KeyQ') dropHeld(e.ctrlKey);
    if (e.code.startsWith('Digit')) { const n = Number(e.code.slice(5)); if (n >= 1 && n <= 9) selectSlot(n - 1); }
  }
  if (['Space', 'ControlLeft', 'Tab'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyW') sprintLatch = false; });
addEventListener('blur', () => keys.clear());
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  const k = 0.0022 * settings.sens;
  player.yaw -= e.movementX * k;
  player.pitch = Math.max(-1.55, Math.min(1.55, player.pitch - e.movementY * k));
});
let holdBreak = false, holdUse = false, repeatT = 0;
function primaryDown() {
  if (targetMob) { attack(targetMob); holdBreak = true; return; }
  if (!survival()) { breakTarget(); repeatT = 0.25; }
  holdBreak = true;
}
canvas.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== canvas) return;
  if (e.button === 0) primaryDown();
  if (e.button === 2) { useAction(); holdUse = true; repeatT = 0.25; }
  if (e.button === 1) { e.preventDefault(); pickBlock(); }
});
addEventListener('mouseup', (e) => { if (e.button === 0) { holdBreak = false; mining = null; } if (e.button === 2) holdUse = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => { if (!paused && !ui.open) selectSlot(sel + Math.sign(e.deltaY)); }, { passive: true });

// ---------- táctil ----------
const touch = new TouchControls($('touch-zone'), $('joy'), $('knob'));
touch.onTap = () => { if (!paused && !ui.open) { if (targetMob) attack(targetMob); else useAction(); } };
touch.onHoldStart = () => { if (!paused && !ui.open) primaryDown(); };
touch.onHoldEnd = () => { holdBreak = false; mining = null; };
TouchControls.hold($('t-jump'), (v) => (touch.jump = v));
TouchControls.hold($('t-down'), (v) => (touch.down = v));
TouchControls.tap($('t-fly'), () => { if (survival()) return; player.flying = !player.flying; player.v[1] = 0; showToast(player.flying ? 'Volando' : 'A pie'); });
TouchControls.tap($('t-inv'), () => (ui.open ? closeUI() : openUI(survival() ? 'player' : 'creative')));
TouchControls.tap($('t-pause'), () => { if (ui.open) ui.hide(); showMenu(); });

// ---------- guardado periódico ----------
let saveDisabled = AI;
function persist() {
  if (CAPTURE || saveDisabled) return;
  const cont: Record<string, { type: string; data: unknown }> = {};
  for (const [k, c] of containers) cont[k] = c.type === 'furnace' ? { type: 'furnace', data: c.f.toJSON() } : { type: 'chest', data: c.slots };
  const s: Save = {
    v: 2, seed, mode, difficulty, edits: world.exportEdits(), facing: Object.fromEntries(world.facing), containers: cont,
    player: { p: player.p.map((n) => Math.round(n * 100) / 100), yaw: player.yaw, pitch: player.pitch, flying: player.flying },
    inv: inv.slots, sel, stats: stats.toJSON(), spawn: spawnPoint,
    time: dayTime, rd: settings.rd, sens: settings.sens, sound: settings.sound,
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* lleno */ }
  dirtySave = false;
}
setInterval(() => { if (dirtySave || !paused) persist(); }, 5000);
addEventListener('beforeunload', persist);
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });

// ---------- modo IA ----------
let ai: AIDriver | null = null;
let aiParts: { pol: Policy; ainv: ConstructorParameters<typeof AIDriver>[3]; hooks: ConstructorParameters<typeof AIDriver>[4] } | null = null;
let aiRound = 1, aiNextAt = 0;
/** Tras conseguir el objetivo: otra ronda en un bosque nuevo, con el inventario vacío. */
function aiNewRound() {
  if (!aiParts) return;
  const ang = Math.random() * Math.PI * 2, d = 400 + Math.random() * 300;
  const s = findSpawn(Math.round(player.p[0] + Math.cos(ang) * d), Math.round(player.p[2] + Math.sin(ang) * d));
  spawnPoint = s;
  placeOnGround(s[0], s[2]);
  player.pitch = 0; camPitch = 0;
  inv.clear(); renderHotbar(true); stats.reset(); hudSig = '';
  aiRound++;
  ai = new AIDriver(aiParts.pol, world, player, aiParts.ainv, aiParts.hooks, $('ai-panel'));
  showToast(`Ronda ${aiRound}: otro bosque, empieza de cero`);
}
let camYaw = player.yaw, camPitch = player.pitch;
async function startAI() {
  try {
    const pol = await Policy.load('./agent.json');
    inv.clear(); renderHotbar(true);
    player.pitch = 0; camPitch = 0; camYaw = player.yaw;
    const ainv = {
      count: (id: number) => inv.count(id),
      add: (id: number, n: number) => { inv.add(mk(id, n)); sfx.play('pop'); },
      remove: (id: number, n: number) => {
        for (let i = 0; i < 36 && n > 0; i++) { const s = inv.slots[i]; if (s && s.id === id) { const k = Math.min(n, s.n); inv.take(i, k); n -= k; } }
      },
    };
    const hooks = {
      breakBlock: (x: number, y: number, z: number) => {
        const id = world.getBlock(x, y, z);
        removeBlockAt(x, y, z, id, false); burst(id, x, y, z); sfx.play('break'); swing = 1;
      },
      placeBlock: (x: number, y: number, z: number, id: number) => {
        if (!world.setBlock(x, y, z, id)) return false;
        world.facing.set(posKey(x, y, z), facingToPlayer()); sfx.play('place'); swing = 1;
        if (id === B.FURNACE) containers.set(posKey(x, y, z), { type: 'furnace', f: new Furnace() });
        return true;
      },
      furnace: (x: number, y: number, z: number) => { const c = containers.get(posKey(x, y, z)); return c?.type === 'furnace' ? c.f : null; },
    };
    aiParts = { pol, ainv, hooks };
    ai = new AIDriver(pol, world, player, ainv, hooks, $('ai-panel'));
    $('ai-panel').classList.remove('hidden');
    document.body.classList.add('ai');
    resume();
  } catch (e) { console.warn(e); showToast('No se pudo cargar la IA'); }
}
$('ai-btn').textContent = AI ? 'Salir del modo IA' : '🤖 Ver jugar a la IA';
$('build-btn').classList.toggle('hidden', AI);
$('build-btn').addEventListener('click', () => { persist(); location.href = location.pathname + '?mansion'; });

// ---------- modo mansión: la IA constructora levanta la mansión del plano ----------
let builder: BuildDriver | null = null;
let orbitCam = false, orbitA = 0, buildCenter = [0, 0, 0];
const avatar = (() => {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, c: number, x: number, y: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c }));
    m.position.set(x, y, 0); g.add(m); return m;
  };
  box(0.5, 0.5, 0.5, 0xd9a066, 0, 1.55); box(0.5, 0.7, 0.28, 0x2f7fd1, 0, 0.95);
  box(0.2, 0.7, 0.22, 0xd9a066, -0.35, 0.95); box(0.2, 0.7, 0.22, 0xd9a066, 0.35, 0.95);
  box(0.22, 0.65, 0.24, 0x3b3b8f, -0.12, 0.3); box(0.22, 0.65, 0.24, 0x3b3b8f, 0.12, 0.3);
  box(0.52, 0.14, 0.52, 0xffd84a, 0, 1.86);           // casco de obra
  g.visible = false; scene.add(g); return g;
})();
async function startBuild() {
  try {
    const pol = await Policy.load('./builder.json', BUILD_DIMS);
    const bp = mansion();
    // terreno: se allana una explanada para la obra (la IA solo construye; no cava)
    const px = Math.floor(player.p[0]), pz = Math.floor(player.p[2]);
    const g = world.surface(px, pz);
    const ox = px + 6, oz = pz - Math.floor(bp.sz / 2), oy = g + 1, M = 12;
    for (let x = ox - M; x < ox + bp.sx + M; x++) for (let z = oz - M; z < oz + bp.sz + M; z++) {
      const cx = x >> 4, cz = z >> 4;
      if (!world.chunks.has(ckey(cx, cz))) world.chunks.set(ckey(cx, cz), world.generate(cx, cz));
      for (let y = g + 1; y < Math.min(H, g + 45); y++) if (world.getBlock(x, y, z) !== B.AIR) world.setBlock(x, y, z, B.AIR);
      for (let y = g - 4; y < g; y++) if (!SOLID[world.getBlock(x, y, z)] || world.getBlock(x, y, z) === B.WATER) world.setBlock(x, y, z, B.DIRT);
      world.setBlock(x, g, z, B.GRASS);
    }
    player.p = [ox - 3.5, g + 1.01, oz + bp.sz / 2]; player.v = [0, 0, 0];
    player.yaw = -Math.PI / 2; player.pitch = 0; camYaw = player.yaw; camPitch = 0; player.flying = false;
    buildCenter = [ox + bp.sx / 2, oy + 8, oz + bp.sz / 2];
    inv.clear(); renderHotbar(true);
    builder = new BuildDriver(pol, world, player, bp, ox, oy, oz, {
      place: (x, y, z, id) => { world.setBlock(x, y, z, id); if (builder && builder.speed <= 4) sfx.play('place', 0.5); swing = 1; },
      remove: (x, y, z) => { world.setBlock(x, y, z, B.AIR); },
    }, $('ai-panel'), () => { orbitCam = !orbitCam; });
    builder.onRescue = () => { if (builder!.body.rescues === 1) showToast('La IA se había quedado atascada: la pongo junto a la obra'); };
    $('ai-panel').classList.remove('hidden'); $('ai-panel').classList.add('build');
    document.body.classList.add('ai');
    showToast('La IA va a construir una mansión de ' + bp.count + ' bloques');
    resume();
  } catch (e) { console.warn(e); showToast('No se pudo cargar la IA constructora'); }
}
$('ai-btn').addEventListener('click', () => { persist(); location.href = location.pathname + (AI ? '' : '?ia'); });

// ---------- bucle ----------
let fps = 0, fpsAcc = 0, fpsN = 0, elapsed = 0, lastStep = 0, lastJumps = 0, uiRefresh = 0;
const dirV = new THREE.Vector3();

function updateMining(dt: number) {
  if (!holdBreak || !target || targetMob || !survival()) { mining = null; crack.visible = false; return; }
  const { x, y, z, id } = target;
  if (!mining || mining.x !== x || mining.y !== y || mining.z !== z) mining = { x, y, z, prog: 0 };
  const t = breakTime(id, heldId());
  if (t === Infinity) { crack.visible = false; return; }
  mining.prog += t === 0 ? 1 : dt / t;
  if (swing < 0.35) swing = 1;
  mineFx -= dt;
  if (mineFx <= 0) { mineFx = 0.25; sfx.play('hit', 0.8); burst(id, x, y, z, 2); }
  if (mining.prog >= 1) { breakTarget(); crack.visible = false; return; }
  crack.visible = true;
  crack.position.set(x + 0.5, y + 0.5, z + 0.5);
  crackTex.offset.x = Math.min(9, Math.floor(mining.prog * 10)) / 10;
}

function tick(dt: number) {
  elapsed += dt;
  if ((!paused || CAPTURE) && !MANSION) dayTime = (dayTime + dt / DAY_LEN) % 1;
  attackCD -= dt;
  if (touch.lookX || touch.lookY) {
    const k = 0.0055 * settings.sens;
    player.yaw -= touch.lookX * k;
    player.pitch = Math.max(-1.55, Math.min(1.55, player.pitch - touch.lookY * k));
    touch.lookX = touch.lookY = 0;
  }
  const active = !paused && !ui.open && !dead;
  const kd = (c: string) => (active && keys.has(c) ? 1 : 0);
  const inp = {
    f: kd('KeyW') - kd('KeyS') + (active ? touch.my : 0),
    r: kd('KeyD') - kd('KeyA') + (active ? touch.mx : 0),
    jump: !!(kd('Space') || (active && touch.jump)),
    down: !!(kd('ShiftLeft') || kd('ShiftRight') || (active && touch.down)),
    sprint: !!(kd('ControlLeft') || sprintLatch || (TOUCH && touch.my > 0.92)),
  };
  if (eating) inp.sprint = false;
  player.canSprint = !survival() || stats.food > 6;
  const pcx = Math.floor(player.p[0] / CS), pcz = Math.floor(player.p[2] / CS);
  if (world.chunks.has(ckey(pcx, pcz)) && !dead) {
    const ox = player.p[0], oz = player.p[2];
    if (builder) {
      const was = builder.finished;
      if (active) builder.update(dt);
      if (!was && builder.finished) { const s = Math.round(builder.steps * 0.15); showToast(`¡Mansión terminada en ${Math.floor(s / 60)} min ${s % 60} s de juego!`); orbitCam = true; }
    } else if (ai) {
      if (active && ai.update(dt)) {
        const tg = ai.body.target, tool = tg ? ai.body.bestTool(tg.id) : 0;
        if (ai.last === 10) { if (swing < 0.35) swing = 1; mineFx -= 0.15; if (mineFx <= 0 && tg) { mineFx = 0.3; sfx.play('hit', 0.8); burst(tg.id, tg.x, tg.y, tg.z, 2); } }
        if (ai.done[ai.done.length - 1] && !aiNextAt) { aiNextAt = elapsed + 5; const s = Math.round(ai.steps * 0.15); showToast(`¡Pico de hierro conseguido en ${Math.floor(s / 60)} min ${s % 60} s!`); }
        const ti = tool ? inv.slots.findIndex((s) => s?.id === tool) : -1;
        if (ti >= 0 && ti < 9) sel = ti;
      }
      if (aiNextAt && elapsed >= aiNextAt) { aiNextAt = 0; aiNewRound(); }
    } else player.update(dt, inp, world);
    if (player.p[1] < -40) { if (survival()) { deathMsg = 'Caíste al vacío.'; hurtPlayer(1000); } else placeOnGround(player.p[0], player.p[2]); }
    if (survival()) {
      const moved = Math.hypot(player.p[0] - ox, player.p[2] - oz);
      if (player.sprinting) stats.exhaust(0.1 * moved); else if (player.inWater) stats.exhaust(0.01 * moved);
      if (player.jumps !== lastJumps) { stats.exhaust((player.jumps - lastJumps) * (player.sprinting ? 0.2 : 0.05)); lastJumps = player.jumps; }
      if (player.landed > 3) { deathMsg = 'Caíste desde muy alto.'; hurtPlayer(Math.floor(player.landed - 3)); }
      const hurt = stats.tick(dt, { underwater: player.eyeInWater, peaceful: difficulty === 'peaceful' });
      if (hurt) { deathMsg = player.eyeInWater ? 'Te ahogaste.' : 'Moriste de hambre.'; sfx.play('hurt'); hurtFlash = 0.35; if (stats.dead) die(); }
    }
    player.landed = 0;
  }
  document.body.classList.toggle('flying', player.flying);
  if (player.onGround && player.walked - lastStep > 1.9) { lastStep = player.walked; sfx.play('step'); }

  const shake = hurtFlash > 0 ? Math.sin(hurtFlash * 40) * hurtFlash * 0.15 : 0;
  hurtFlash = Math.max(0, hurtFlash - dt);
  $('hurt-tint').style.opacity = String(Math.min(1, hurtFlash * 3));
  camera.position.set(player.p[0], player.p[1] + EYE - (player.sneaking ? 0.12 : 0), player.p[2]);
  avatar.visible = !!builder && orbitCam;
  document.body.classList.toggle('orbit', !!builder && orbitCam);
  if (builder) hand.visible = !orbitCam;
  if (builder && orbitCam) {
    // vista exterior: la cámara gira despacio alrededor de la obra
    orbitA += dt * 0.12;
    const R = 40;
    camera.position.set(buildCenter[0] + Math.cos(orbitA) * R, buildCenter[1] + 16, buildCenter[2] + Math.sin(orbitA) * R);
    camera.lookAt(buildCenter[0], buildCenter[1] - 2, buildCenter[2]);
    avatar.position.set(player.p[0], player.p[1], player.p[2]); avatar.rotation.y = player.yaw;
    camYaw = camera.rotation.y; camPitch = camera.rotation.x;
  } else if (ai || builder) {
    let dy = player.yaw - camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    camYaw += dy * Math.min(1, dt * 9); camPitch += (player.pitch - camPitch) * Math.min(1, dt * 9);
  } else { camYaw = player.yaw; camPitch = player.pitch; }
  if (!(builder && orbitCam)) camera.rotation.set(camPitch, camYaw, shake);
  const fovT = player.sprinting ? 84 : 75;
  if (Math.abs(camera.fov - fovT) > 0.1) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();

  updateChunks(CAPTURE ? 1e9 : 7);

  camera.getWorldDirection(dirV);
  const eye = [camera.position.x, camera.position.y, camera.position.z], dir = [dirV.x, dirV.y, dirV.z];
  target = raycast(world, eye, dir, reach(), (id) => id !== B.WATER);
  const mh = mobs.raycast(eye, dir, Math.min(reach(), 3.5));
  targetMob = mh && (!target || mh.t < target.t) ? mh.mob : null;
  if (targetMob) target = null;
  if (ai) { target = ai.body.target; targetMob = null; }
  if (target) {
    highlight.visible = true;
    const k = KIND[target.id], small = k === Kind.Cross || k === Kind.Torch;
    highlight.scale.set(small ? 0.5 : 1, small ? 0.7 : 1, small ? 0.5 : 1);
    highlight.position.set(target.x + 0.5, target.y + (small ? 0.35 : 0.5), target.z + 0.5);
  } else highlight.visible = false;

  if (ai) {
    const m = ai.body.mining;
    crack.visible = !!m;
    if (m) { crack.position.set(m.x + 0.5, m.y + 0.5, m.z + 0.5); crackTex.offset.x = Math.min(9, Math.floor(m.prog * 10)) / 10; }
  } else if (active) {
    updateMining(dt);
    if (holdBreak && targetMob && attackCD <= 0) attack(targetMob);
    if ((holdBreak && !survival() && !targetMob) || holdUse) {
      repeatT -= dt;
      if (repeatT <= 0) { repeatT = 0.22; if (holdUse) useAction(); else breakTarget(); }
    }
  } else crack.visible = false;
  if (eating) {
    eating.t += dt;
    if (Math.floor(eating.t * 5) !== Math.floor((eating.t - dt) * 5)) sfx.play('eat');
    const s = heldSlot(), food = s && itemDef(s.id).food;
    if (!food || sel !== eating.slot) eating = null;
    else if (eating.t >= 1.4) {
      stats.eat(food.hunger, food.sat); inv.take(sel, 1); eating = null; renderHotbar(true); dirtySave = true;
    }
  }
  // hornos
  for (const c of containers.values()) if (c.type === 'furnace') c.f.tick(dt);
  if (ui.open && ui.furnace && (uiRefresh -= dt) <= 0) { uiRefresh = 0.25; ui.render(); }

  const hostile = survival() && difficulty === 'normal';
  mobs.update(dt, {
    center: player.p, hostile,
    player: hostile && !dead ? player.p : null,
    day: daylight,
    attack: (dmg, mob) => { deathMsg = 'Un zombi acabó contigo.'; hurtPlayer(dmg, mob.p); },
    light: entityLight,
    ready: (x, z) => chunkMeshes.has(ckey(Math.floor(x) >> 4, Math.floor(z) >> 4)),
    drop: (id, n, x, y, z) => dropStack(mk(id, n), x, y, z),
    poof,
  });
  drops.update(dt, world, dead ? null : player.p, (st) => {
    const left = inv.add(st);
    if (left < st.n) { renderHotbar(); dirtySave = true; }
    return left;
  }, () => sfx.play('pop', 0.8 + Math.random() * 0.6));
  updateParticles(dt);
  updateHand(dt);
  updateSky(elapsed);
  renderHud();
  renderHotbar();

  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
  if (showDebug) {
    const p = player.p, c = world.column(Math.floor(p[0]), Math.floor(p[2]));
    const info = renderer.info.render;
    $('debug').textContent =
      `Bloques ${__BUILD__}  ${fps} fps  ${survival() ? 'supervivencia' : 'creativo'}\nXYZ ${p[0].toFixed(1)} ${p[1].toFixed(1)} ${p[2].toFixed(1)}\nChunk ${pcx} ${pcz}  bioma ${['océano', 'llanura', 'desierto', 'montaña', 'nieve', 'bosque'][c.biome]}\n` +
      `Chunks: ${world.chunks.size} datos, ${chunkMeshes.size} mallas · criaturas ${mobs.list.length} · objetos ${drops.list.length}\nDibujado: ${info.calls} llamadas, ${info.triangles} triángulos\n` +
      `Mira a: ${target ? `${BLOCKS[target.id].name} (${target.x} ${target.y} ${target.z})` : targetMob ? targetMob.type : '—'}\nHora: ${Math.floor(((dayTime * 24) + 6) % 24)}:00  ${player.flying ? 'volando' : ''}`;
  }
}
function render() {
  renderer.info.reset();
  renderer.clear();
  renderer.render(scene, camera);
  renderer.clearDepth();
  renderer.render(handScene, camera);
}

let last = performance.now();
function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(dt);
  render();
  requestAnimationFrame(loop);
}

// ---------- arranque ----------
renderHotbar(true);
syncModeButtons();
setTimeout(() => {
  const R0 = Math.min(settings.rd, 3), pcx = Math.floor(player.p[0] / CS), pcz = Math.floor(player.p[2] / CS);
  for (let dz = -R0 - 1; dz <= R0 + 1; dz++) for (let dx = -R0 - 1; dx <= R0 + 1; dx++) if (!world.chunks.has(ckey(pcx + dx, pcz + dz))) world.generate(pcx + dx, pcz + dz);
  for (let dz = -R0; dz <= R0; dz++) for (let dx = -R0; dx <= R0; dx++) buildMesh(pcx + dx, pcz + dz);
  if (!save?.player) placeOnGround(player.p[0], player.p[2]);
  else if (player.collides(world)) placeOnGround(player.p[0], player.p[2]);
  $('loading').classList.add('hidden');
  if (CAPTURE) { paused = false; started = true; $('menu').classList.add('hidden'); }
  if (stats.dead) die();
  lab.ready = true;
  if (MANSION) startBuild(); else if (AI) startAI();
  requestAnimationFrame((t) => { last = t; loop(t); });
}, 30);

// ---------- API de pruebas ----------
const lab = {
  ready: false,
  world, player, settings, inv, stats, mobs, drops, containers, ui, scene, meshChunk,
  state: () => ({
    p: player.p.slice(), v: player.v.slice(), onGround: player.onGround, flying: player.flying, inWater: player.inWater,
    chunks: world.chunks.size, meshes: chunkMeshes.size, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    target: target && { ...target }, targetMob: targetMob?.type ?? null, sel, hand: heldId(), dayTime, fps, mode, dead,
    health: stats.health, food: stats.food, mobs: mobs.list.length, drops: drops.list.length,
  }),
  step(dt: number, n = 1, inp?: Partial<{ f: number; r: number; jump: boolean; mine: boolean }>) {
    if (inp) { if (inp.f !== undefined) touch.my = inp.f; if (inp.r !== undefined) touch.mx = inp.r; if (inp.jump !== undefined) touch.jump = inp.jump; if (inp.mine) holdBreak = true; }
    for (let i = 0; i < n; i++) tick(dt);
    if (inp) { touch.mx = touch.my = 0; touch.jump = false; if (inp.mine) holdBreak = false; }
    render();
  },
  teleport(x: number, z: number, y?: number) { if (y === undefined) placeOnGround(x, z); else { player.p = [x, y, z]; player.v = [0, 0, 0]; player.landed = 0; } },
  look(yaw: number, pitch: number) { player.yaw = yaw; player.pitch = pitch; },
  time(t: number) { dayTime = t; },
  setMode, select: selectSlot,
  give(id: number, n = 1) { const left = inv.add(mk(id, n)); renderHotbar(true); return left; },
  setSlot(i: number, id: number, n = 1) { inv.slots[i] = id ? mk(id, n) : null; renderHotbar(true); },
  breakBlock: breakTarget, use: useAction, primaryDown, openUI, closeUI, attack: () => targetMob && attack(targetMob),
  fly(v: boolean) { player.flying = v; },
  bench() {
    const w = new World(seed + 1);
    let t = performance.now();
    for (let z = 0; z < 8; z++) for (let x = 0; x < 8; x++) w.generate(x + 100, z);
    const gen = (performance.now() - t) / 64;
    t = performance.now();
    for (let z = 1; z < 7; z++) for (let x = 1; x < 7; x++) meshChunk(w, x + 100, z);
    return { gen, mesh: (performance.now() - t) / 36 };
  },
};
(window as unknown as { lab: typeof lab }).lab = lab;
