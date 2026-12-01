import * as THREE from 'three';
import './style.css';
import { B, BLOCKS, CUTOUT, HOTBAR_DEFAULT, KIND, Kind, PLACEABLE, SHADOW, SOLID, TILES } from './blocks';
import { CS, H, SEA, World, ckey } from './world';
import { meshChunk, tileUV, type MeshPart } from './mesher';
import { EYE, Player, raycast, type Hit } from './player';
import { blockIcon, buildAtlas } from './textures';
import { Sfx } from './sfx';
import { TouchControls } from './touch';
import { Simplex } from './noise';

declare const __BUILD__: string;

const qs = new URLSearchParams(location.search);
const CAPTURE = qs.has('capture');
const TOUCH = qs.has('touch') || (!qs.has('desktop') && matchMedia('(pointer: coarse)').matches);
const SAVE_KEY = 'bloques-save-v1';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
if (TOUCH) document.body.classList.add('touch');

// ---------- guardado ----------
interface Save {
  v: 1; seed: number; edits: Record<string, number[]>;
  player?: { p: number[]; yaw: number; pitch: number; flying: boolean };
  hotbar?: number[]; sel?: number; time?: number; rd?: number; sens?: number; sound?: boolean;
}
function loadSave(): Save | null {
  if (CAPTURE) return null;
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); return s && s.v === 1 ? s : null; } catch { return null; }
}
let save = loadSave();
let seed = save?.seed ?? Math.floor(Math.random() * 2 ** 31);
if (qs.has('seed')) { const s = Number(qs.get('seed')); if (save && save.seed !== s) save = null; seed = s; }
const world = new World(seed);
world.importEdits(save?.edits);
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
const tex = new THREE.CanvasTexture(atlas.canvas);
tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
tex.colorSpace = THREE.SRGBColorSpace;
const matOpaque = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true });
const matCutout = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.5 });
const matWater = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide });
const worldMats = [matOpaque, matCutout, matWater];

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
  // cambios del jugador: se rehacen en el acto
  for (const k of world.dirty) {
    if (chunkMeshes.has(k)) { const [cx, cz] = k.split(',').map(Number); buildMesh(cx, cz); }
  }
  world.dirty.clear();
  for (const k of chunkMeshes.keys()) {
    const [cx, cz] = k.split(',').map(Number);
    if ((cx - pcx) ** 2 + (cz - pcz) ** 2 > (R + 2) ** 2) dropMesh(k);
  }
  if (world.chunks.size > offsets.length * 1.5) {
    for (const [k, ch] of world.chunks) if ((ch.cx - pcx) ** 2 + (ch.cz - pcz) ** 2 > (R + 4) ** 2 && !chunkMeshes.has(k)) world.chunks.delete(k);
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
function findSpawn(): number[] {
  for (let r = 0; r < 400; r += 8) {
    for (let a = 0; a < 8; a++) {
      const x = Math.round(Math.cos(a * Math.PI / 4) * r), z = Math.round(Math.sin(a * Math.PI / 4) * r);
      const c = world.column(x, z);
      if (c.h > SEA + 1 && c.h < 80) {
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
}
if (save?.player) {
  player.p = save.player.p.slice(); player.yaw = save.player.yaw; player.pitch = save.player.pitch; player.flying = save.player.flying;
} else {
  const s = findSpawn();
  placeOnGround(s[0], s[2]);
  player.yaw = Math.PI * 0.75;
}

// ---------- cielo ----------
const DAY_LEN = 1200;
let dayTime = save?.time ?? 0.08;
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

// nubes: plano con textura de celdas que sigue al jugador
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
const CLOUD_CELL = 12, CLOUD_SPAN = 64 * CLOUD_CELL;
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
let brightness = 1;
function updateSky(time: number) {
  const a = dayTime * Math.PI * 2, sy = Math.sin(a), sx = Math.cos(a);
  const day = THREE.MathUtils.smoothstep(sy, -0.2, 0.25);
  skyColor.copy(C_NIGHT).lerp(C_DAY, day);
  const dusk = Math.max(0, 1 - Math.abs(sy) / 0.28);
  skyColor.lerp(C_SUNSET, dusk * 0.45);
  brightness = 0.3 + 0.7 * day;
  const lin = brightness ** 2.2;
  for (const m of worldMats) m.color.setScalar(lin);
  // luz local para el bloque de la mano (más oscuro en cuevas / bajo techo)
  const ex = Math.floor(player.p[0]), ey = Math.floor(player.p[1] + EYE), ez = Math.floor(player.p[2]);
  let depth = 0;
  for (let y = H - 1; y > ey; y--) if (SHADOW[world.getBlock(ex, y, ez)]) { depth = y - ey; break; }
  const local = depth ? Math.max(0.3, 0.66 - depth * 0.03) : 1;
  handMat.color.setScalar(lin * local ** 2.2);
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

// ---------- bloque en la mano ----------
const handMat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
const hand = new THREE.Mesh(new THREE.BufferGeometry(), handMat);
handScene.add(hand);
let handId = -1, swing = 0;
function setHand(id: number) {
  if (id === handId) return;
  handId = id;
  const b = BLOCKS[id];
  let g: THREE.BufferGeometry;
  if (b.kind === Kind.Cross) {
    g = new THREE.PlaneGeometry(1, 1);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) { const [u, v] = tileUV(b.tiles[2], uv.getX(i), uv.getY(i)); uv.setXY(i, u, v); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(uv.count * 3).fill(1), 3));
  } else {
    g = new THREE.BoxGeometry(1, 1, 1);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const col: number[] = [];
    const slots = [2, 2, 0, 1, 2, 2], shades = [0.75, 0.75, 1, 0.5, 0.9, 0.9];
    for (let i = 0; i < uv.count; i++) {
      const f = Math.floor(i / 4);
      const [u, v] = tileUV(b.tiles[slots[f]], uv.getX(i), uv.getY(i));
      uv.setXY(i, u, v);
      const s = shades[f] ** 2.2; col.push(s, s, s);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  hand.geometry.dispose();
  hand.geometry = g;
  handMat.transparent = id === B.WATER; handMat.opacity = id === B.WATER ? 0.8 : 1;
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3();
function updateHand(dt: number) {
  swing = Math.max(0, swing - dt * 5);
  const s = Math.sin(swing * Math.PI);
  const bob = player.onGround ? Math.sin(player.walked * 2.2) * 0.025 : 0;
  _v.set(0.62 - s * 0.15, -0.58 - s * 0.12 + bob, -0.95 + s * 0.12).applyQuaternion(camera.quaternion);
  hand.position.copy(camera.position).add(_v);
  _e.set(-0.25 - s * 0.6, 0.75 + s * 0.2, 0.05);
  _q.setFromEuler(_e);
  hand.quaternion.copy(camera.quaternion).multiply(_q);
  hand.scale.setScalar(0.42);
}

// ---------- selección, partículas ----------
const highlight = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.65 }));
highlight.visible = false;
scene.add(highlight);
let target: Hit | null = null;

interface Particle { m: THREE.Mesh; v: THREE.Vector3; life: number }
const particles: Particle[] = [];
const pGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
const pMats = new Map<number, THREE.MeshBasicMaterial>();
function burst(id: number, x: number, y: number, z: number) {
  let m = pMats.get(id);
  if (!m) {
    const c = atlas.avg[TILES[id][2]];
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255).convertSRGBToLinear() });
    pMats.set(id, m);
  }
  for (let i = 0; i < 14; i++) {
    const mesh = new THREE.Mesh(pGeo, m);
    mesh.position.set(x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6);
    scene.add(mesh);
    particles.push({ m: mesh, v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4 + 1, (Math.random() - 0.5) * 4), life: 0.5 + Math.random() * 0.4 });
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

// ---------- acciones ----------
const sfx = new Sfx();
sfx.muted = !settings.sound;
let hotbar = save?.hotbar?.length === 9 ? save.hotbar.slice() : HOTBAR_DEFAULT.slice();
let sel = save?.sel ?? 0;
let dirtySave = false;

function breakBlock() {
  if (!target) return;
  const { x, y, z, id } = target;
  if (id === B.BEDROCK && y === 0) return;
  world.setBlock(x, y, z, B.AIR);
  const above = world.getBlock(x, y + 1, z);
  if (KIND[above] === Kind.Cross) world.setBlock(x, y + 1, z, B.AIR);
  if (y <= SEA) for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]])
    if (world.getBlock(x + dx, y + dy, z + dz) === B.WATER) { world.setBlock(x, y, z, B.WATER); break; }
  burst(id, x, y, z);
  sfx.play('break', id === B.GLASS ? 2 : id === B.LEAVES || id === B.TALLGRASS ? 1.5 : 1);
  swing = 1; dirtySave = true;
  target = null;
}
function placeBlock() {
  if (!target) return;
  const id = hotbar[sel];
  let x = target.x, y = target.y, z = target.z;
  if (KIND[target.id] !== Kind.Cross) { x += target.nx; y += target.ny; z += target.nz; }
  if (y < 0 || y >= H) return;
  const cur = world.getBlock(x, y, z);
  if (cur !== B.AIR && cur !== B.WATER && KIND[cur] !== Kind.Cross) return;
  if (SOLID[id] && player.overlaps(x, y, z)) return;
  if (KIND[id] === Kind.Cross) { const below = world.getBlock(x, y - 1, z); if (below !== B.GRASS && below !== B.DIRT) return; }
  world.setBlock(x, y, z, id);
  sfx.play('place');
  swing = 1; dirtySave = true;
}
function pickBlock() {
  if (!target) return;
  const i = hotbar.indexOf(target.id);
  if (i >= 0) selectSlot(i); else { hotbar[sel] = target.id; renderHotbar(); showToast(BLOCKS[target.id].name); }
}

// ---------- interfaz ----------
const icons = new Map<number, string>();
const icon = (id: number) => { let s = icons.get(id); if (!s) { s = blockIcon(atlas.canvas, id); icons.set(id, s); } return s; };
let toastTimer = 0;
function showToast(t: string) {
  const el = $('toast'); el.textContent = t; el.style.opacity = '1';
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (el.style.opacity = '0'), 1500);
}
function renderHotbar() {
  const hb = $('hotbar');
  hb.innerHTML = '';
  hotbar.forEach((id, i) => {
    const s = document.createElement('div');
    s.className = 'slot' + (i === sel ? ' sel' : '');
    s.innerHTML = `<span class="num">${i + 1}</span><img src="${icon(id)}" alt="">`;
    s.addEventListener('pointerdown', (e) => { e.stopPropagation(); selectSlot(i); });
    s.addEventListener('touchstart', (e) => { e.stopPropagation(); e.preventDefault(); selectSlot(i); }, { passive: false });
    hb.appendChild(s);
  });
  setHand(hotbar[sel]);
  dirtySave = true;
}
function selectSlot(i: number) {
  sel = (i + 9) % 9;
  renderHotbar();
  showToast(BLOCKS[hotbar[sel]].name);
}
function buildInventory() {
  const g = $('inv-grid');
  g.innerHTML = '';
  for (const id of PLACEABLE) {
    const s = document.createElement('div');
    s.className = 'slot'; s.title = BLOCKS[id].name;
    s.innerHTML = `<img src="${icon(id)}" alt="">`;
    s.addEventListener('click', () => { hotbar[sel] = id; renderHotbar(); showToast(BLOCKS[id].name); if (!TOUCH) closeInventory(); });
    g.appendChild(s);
  }
}
let invOpen = false, paused = true;
function openInventory() { invOpen = true; $('inventory').classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock(); }
function closeInventory() { invOpen = false; $('inventory').classList.add('hidden'); resume(); }
function showMenu() { paused = true; $('menu').classList.remove('hidden'); $('play').textContent = started ? 'Volver al juego' : 'Jugar'; }
let started = false;
function resume() {
  started = true;
  $('menu').classList.add('hidden');
  if (TOUCH) { paused = false; return; }
  canvas.requestPointerLock?.()?.catch?.(() => {});
}
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) { paused = false; $('menu').classList.add('hidden'); }
  else if (!invOpen && !CAPTURE) showMenu();
});

$('help').innerHTML = TOUCH
  ? '<b>Joystick izquierdo</b>: moverse · <b>Arrastrar a la derecha</b>: mirar<br><b>Toque</b>: poner bloque · <b>Mantener</b>: romper<br><b>⤒</b>: saltar / subir · <b>✈</b>: volar · <b>▦</b>: bloques'
  : '<b>WASD</b>: moverse · <b>Ratón</b>: mirar · <b>Espacio</b>: saltar<br><b>Clic izq.</b>: romper · <b>Clic der.</b>: poner · <b>Clic central</b>: copiar bloque<br><b>1-9 / rueda</b>: elegir bloque · <b>E</b>: inventario<br><b>Ctrl o doble W</b>: correr · <b>Shift</b>: agacharse / bajar<br><b>F o doble Espacio</b>: volar · <b>F3</b>: depuración · <b>Esc</b>: pausa';
$('build').textContent = `semilla ${seed} · versión ${__BUILD__}`;
const rdIn = $<HTMLInputElement>('rd'), sensIn = $<HTMLInputElement>('sens'), soundIn = $<HTMLInputElement>('sound');
rdIn.value = String(settings.rd); sensIn.value = String(settings.sens); soundIn.checked = settings.sound;
const syncLabels = () => { $('rd-val').textContent = `${settings.rd} chunks`; $('sens-val').textContent = settings.sens.toFixed(1); };
syncLabels();
rdIn.addEventListener('input', () => { settings.rd = Number(rdIn.value); computeOffsets(); syncLabels(); dirtySave = true; });
sensIn.addEventListener('input', () => { settings.sens = Number(sensIn.value); syncLabels(); dirtySave = true; });
soundIn.addEventListener('change', () => { settings.sound = soundIn.checked; sfx.muted = !settings.sound; dirtySave = true; });
$('play').addEventListener('click', () => { resume(); if (TOUCH && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); });
$('new-world').addEventListener('click', () => {
  if (!confirm('¿Crear un mundo nuevo? Se perderá el actual.')) return;
  localStorage.removeItem(SAVE_KEY); saveDisabled = true;
  location.href = location.pathname;
});
$('inv-close').addEventListener('click', closeInventory);

// ---------- teclado y ratón ----------
const keys = new Set<string>();
let lastSpace = 0, lastW = 0, sprintLatch = false, showDebug = false;
addEventListener('keydown', (e) => {
  if (e.code === 'F3') { e.preventDefault(); showDebug = !showDebug; $('debug').style.display = showDebug ? 'block' : 'none'; return; }
  if (e.code === 'KeyE') { if (invOpen) closeInventory(); else if (!paused) openInventory(); return; }
  if (paused) return;
  if (!e.repeat) {
    if (e.code === 'Space') { const t = performance.now(); if (t - lastSpace < 280) { player.flying = !player.flying; player.v[1] = 0; } lastSpace = t; }
    if (e.code === 'KeyW') { const t = performance.now(); if (t - lastW < 280) sprintLatch = true; lastW = t; }
    if (e.code === 'KeyF') { player.flying = !player.flying; player.v[1] = 0; }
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
let holdBreak = false, holdPlace = false, repeatT = 0;
canvas.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== canvas) return;
  if (e.button === 0) { breakBlock(); holdBreak = true; repeatT = 0.25; }
  if (e.button === 2) { placeBlock(); holdPlace = true; repeatT = 0.25; }
  if (e.button === 1) { e.preventDefault(); pickBlock(); }
});
addEventListener('mouseup', (e) => { if (e.button === 0) holdBreak = false; if (e.button === 2) holdPlace = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => { if (!paused && !invOpen) selectSlot(sel + Math.sign(e.deltaY)); }, { passive: true });

// ---------- táctil ----------
const touch = new TouchControls($('touch-zone'), $('joy'), $('knob'));
touch.onTap = () => { if (!paused) placeBlock(); };
touch.onHold = () => { if (!paused) breakBlock(); };
TouchControls.hold($('t-jump'), (v) => (touch.jump = v));
TouchControls.hold($('t-down'), (v) => (touch.down = v));
TouchControls.tap($('t-fly'), () => { player.flying = !player.flying; player.v[1] = 0; showToast(player.flying ? 'Volando' : 'A pie'); });
TouchControls.tap($('t-inv'), () => (invOpen ? closeInventory() : openInventory()));
TouchControls.tap($('t-pause'), () => showMenu());

// ---------- guardado periódico ----------
let saveDisabled = false;
function persist() {
  if (CAPTURE || saveDisabled) return;
  const s: Save = {
    v: 1, seed, edits: world.exportEdits(),
    player: { p: player.p.map((n) => Math.round(n * 100) / 100), yaw: player.yaw, pitch: player.pitch, flying: player.flying },
    hotbar, sel, time: dayTime, rd: settings.rd, sens: settings.sens, sound: settings.sound,
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* lleno */ }
  dirtySave = false;
}
setInterval(() => { if (dirtySave || !paused) persist(); }, 5000);
addEventListener('beforeunload', persist);
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });

// ---------- bucle ----------
let fps = 0, fpsAcc = 0, fpsN = 0, elapsed = 0, lastStep = 0;
const dirV = new THREE.Vector3();
function tick(dt: number) {
  elapsed += dt;
  if (!paused || CAPTURE) dayTime = (dayTime + dt / DAY_LEN) % 1;
  // mirar (táctil)
  if (touch.lookX || touch.lookY) {
    const k = 0.0055 * settings.sens;
    player.yaw -= touch.lookX * k;
    player.pitch = Math.max(-1.55, Math.min(1.55, player.pitch - touch.lookY * k));
    touch.lookX = touch.lookY = 0;
  }
  const active = !paused && !invOpen;
  const kd = (c: string) => (active && keys.has(c) ? 1 : 0);
  const inp = {
    f: kd('KeyW') - kd('KeyS') + (active ? touch.my : 0),
    r: kd('KeyD') - kd('KeyA') + (active ? touch.mx : 0),
    jump: !!(kd('Space') || (active && touch.jump)),
    down: !!(kd('ShiftLeft') || kd('ShiftRight') || (active && touch.down)),
    sprint: !!(kd('ControlLeft') || sprintLatch || (TOUCH && touch.my > 0.92)),
  };
  const pcx = Math.floor(player.p[0] / CS), pcz = Math.floor(player.p[2] / CS);
  if (world.chunks.has(ckey(pcx, pcz))) {
    player.update(dt, inp, world);
    if (player.p[1] < -40) placeOnGround(player.p[0], player.p[2]);
  }
  document.body.classList.toggle('flying', player.flying);
  if (player.onGround && player.walked - lastStep > 1.9) { lastStep = player.walked; sfx.play('step'); }

  camera.position.set(player.p[0], player.p[1] + EYE - (player.sneaking ? 0.12 : 0), player.p[2]);
  camera.rotation.set(player.pitch, player.yaw, 0);
  const fovT = player.sprinting ? 84 : 75;
  if (Math.abs(camera.fov - fovT) > 0.1) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();

  updateChunks(CAPTURE ? 1e9 : 7);

  camera.getWorldDirection(dirV);
  target = raycast(world, [camera.position.x, camera.position.y, camera.position.z], [dirV.x, dirV.y, dirV.z], 6, (id) => id !== B.WATER);
  if (target) {
    highlight.visible = true;
    const cross = KIND[target.id] === Kind.Cross;
    highlight.scale.set(cross ? 0.7 : 1, cross ? 0.8 : 1, cross ? 0.7 : 1);
    highlight.position.set(target.x + 0.5, target.y + (cross ? 0.4 : 0.5), target.z + 0.5);
  } else highlight.visible = false;

  if (holdBreak || holdPlace) {
    repeatT -= dt;
    if (repeatT <= 0) { repeatT = 0.22; if (holdBreak) breakBlock(); else placeBlock(); }
  }
  updateParticles(dt);
  updateHand(dt);
  updateSky(elapsed);

  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
  if (showDebug) {
    const p = player.p, c = world.column(Math.floor(p[0]), Math.floor(p[2]));
    const info = renderer.info.render;
    $('debug').textContent =
      `Bloques ${__BUILD__}  ${fps} fps\nXYZ ${p[0].toFixed(1)} ${p[1].toFixed(1)} ${p[2].toFixed(1)}\nChunk ${pcx} ${pcz}  bioma ${['océano', 'llanura', 'desierto', 'montaña', 'nieve', 'bosque'][c.biome]}\n` +
      `Chunks: ${world.chunks.size} datos, ${chunkMeshes.size} mallas\nDibujado: ${info.calls} llamadas, ${info.triangles} triángulos\n` +
      `Mira a: ${target ? `${BLOCKS[target.id].name} (${target.x} ${target.y} ${target.z})` : '—'}\nHora: ${Math.floor(((dayTime * 24) + 6) % 24)}:00  ${player.flying ? 'volando' : ''}`;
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
buildInventory();
renderHotbar();
setTimeout(() => {
  // carga inicial: zona cercana antes de mostrar el juego
  const R0 = Math.min(settings.rd, 3), pcx = Math.floor(player.p[0] / CS), pcz = Math.floor(player.p[2] / CS);
  for (let dz = -R0 - 1; dz <= R0 + 1; dz++) for (let dx = -R0 - 1; dx <= R0 + 1; dx++) if (!world.chunks.has(ckey(pcx + dx, pcz + dz))) world.generate(pcx + dx, pcz + dz);
  for (let dz = -R0; dz <= R0; dz++) for (let dx = -R0; dx <= R0; dx++) buildMesh(pcx + dx, pcz + dz);
  if (!save?.player) placeOnGround(player.p[0], player.p[2]);
  else if (player.collides(world)) placeOnGround(player.p[0], player.p[2]);
  $('loading').classList.add('hidden');
  if (CAPTURE) { paused = false; started = true; $('menu').classList.add('hidden'); }
  lab.ready = true;
  requestAnimationFrame((t) => { last = t; loop(t); });
}, 30);

// ---------- API de pruebas ----------
const lab = {
  ready: false,
  world, player, settings,
  state: () => ({
    p: player.p.slice(), v: player.v.slice(), onGround: player.onGround, flying: player.flying, inWater: player.inWater,
    chunks: world.chunks.size, meshes: chunkMeshes.size, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    target: target && { ...target }, sel, hand: hotbar[sel], dayTime, fps,
  }),
  step(dt: number, n = 1, inp?: Partial<{ f: number; r: number; jump: boolean }>) {
    if (inp) { if (inp.f !== undefined) touch.my = inp.f; if (inp.r !== undefined) touch.mx = inp.r; if (inp.jump !== undefined) touch.jump = inp.jump; }
    for (let i = 0; i < n; i++) tick(dt);
    if (inp) { touch.mx = touch.my = 0; touch.jump = false; }
    render();
  },
  teleport(x: number, z: number, y?: number) { if (y === undefined) placeOnGround(x, z); else { player.p = [x, y, z]; player.v = [0, 0, 0]; } },
  look(yaw: number, pitch: number) { player.yaw = yaw; player.pitch = pitch; },
  time(t: number) { dayTime = t; },
  select: selectSlot, setSlot: (id: number) => { hotbar[sel] = id; renderHotbar(); },
  breakBlock, placeBlock,
  fly(v: boolean) { player.flying = v; },
  get CUTOUT() { return CUTOUT; },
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
