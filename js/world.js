// EVEN block world: one camera, one light, one material for every visual on the site.
// The hero runs it live; studio.html bakes the plates from the same code.
import {
  WebGLRenderer, Scene, OrthographicCamera, Color, Vector3, Group, Mesh, PlaneGeometry,
  MeshStandardMaterial, MeshBasicMaterial, ShadowMaterial, DirectionalLight, HemisphereLight, AmbientLight,
  PMREMGenerator, CanvasTexture, SRGBColorSpace, NoToneMapping, PCFShadowMap, LineSegments,
  EdgesGeometry, LineBasicMaterial, RoundedBoxGeometry, RoomEnvironment,
} from '../vendor/three.module.js';

export const COL = { field: '#16804B', ink: '#0E1A13', paper: '#F4F3EE', block: '#F2F1EA', shadow: '#022a15' };

// True isometric: azimuth 45deg, elevation 35.264deg (camera on the (1,1,1) diagonal).
const ISO = new Vector3(1, 1, 1).normalize();

export function createWorld(canvas, opts = {}) {
  const { background = null, dpr = Math.min(window.devicePixelRatio || 1, 2), preserve = false } = opts;
  const LT = Object.assign({ key: 1.6, hemi: 0.58, amb: 0, fill: 0.75, env: 0.12, kx: -6, ky: 9.5, kz: 3, flx: -1, fly: 2, flz: 10 }, opts.light || {});
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: !background, preserveDrawingBuffer: preserve, powerPreference: 'high-performance' });
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  if (!background) renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  if (background) scene.background = new Color(background);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = LT.env;

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const target = new Vector3(0, 0, 0);
  camera.position.copy(ISO).multiplyScalar(60);
  camera.lookAt(target);

  // Key light from the top left of the screen (world -x), shadows fall to the lower right.
  const key = new DirectionalLight(0xffffff, LT.key);
  key.position.set(LT.kx, LT.ky, LT.kz);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.025;
  const sc = key.shadow.camera;
  sc.left = -14; sc.right = 14; sc.top = 14; sc.bottom = -14; sc.near = 1; sc.far = 60;
  scene.add(key, key.target);
  // Sky white, ground bounce in the field green: the side faces pick up the pitch.
  scene.add(new HemisphereLight(0xffffff, new Color(COL.field), LT.hemi));
  scene.add(new AmbientLight(0xffffff, LT.amb));
  // a soft fill from the front (+z, the screen-left face), no shadows. Faces measure about 222 / 199 / 117 in sRGB,
  // matched to the Flow set (216 / 200 / 122, ART.md Art v2)
  const fill = new DirectionalLight(0xffffff, LT.fill);
  fill.position.set(LT.flx, LT.fly, LT.flz);
  scene.add(fill);

  const ground = new Mesh(new PlaneGeometry(400, 400), new ShadowMaterial({ color: new Color(COL.shadow), opacity: 0.30 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const mat = new MeshStandardMaterial({ color: new Color(COL.block), roughness: 0.92, metalness: 0 });

  const view = { w: 1, h: 1, unitsH: 12, fx: 0.5, fy: 0.5, cx: 0, cz: 0 };
  function frame({ unitsH = view.unitsH, fx = view.fx, fy = view.fy, cx = view.cx, cz = view.cz } = {}) {
    Object.assign(view, { unitsH, fx, fy, cx, cz });
    const aspect = view.w / view.h;
    const H = unitsH, W = unitsH * aspect;
    camera.left = -fx * W; camera.right = (1 - fx) * W;
    camera.top = fy * H; camera.bottom = -(1 - fy) * H;
    target.set(cx, 0, cz);
    camera.position.copy(ISO).multiplyScalar(60).add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    key.target.position.copy(target);
    key.position.set(target.x + LT.kx, LT.ky, target.z + LT.kz);
  }
  function resize(w, h) {
    view.w = w; view.h = h;
    renderer.setSize(w, h, false);
    frame();
  }
  const _v = new Vector3();
  function project(x, y, z) {
    _v.set(x, y, z).project(camera);
    return { x: (_v.x + 1) / 2 * view.w, y: (1 - _v.y) / 2 * view.h };
  }
  function render() { renderer.render(scene, camera); }
  // Fit world points into a pixel rect {l, t, r, b}: scale and shift the ortho frame so all of them land inside.
  function fitTo(points, rect) {
    const U0 = 10;
    frame({ unitsH: U0, fx: 0.5, fy: 0.5 });
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of points) { const q = project(p.x, p.y, p.z); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    const s = Math.max((x1 - x0) / (rect.r - rect.l), (y1 - y0) / (rect.b - rect.t));
    const U1 = U0 * s, k = 1 / s;
    const ox = ((x0 + x1) / 2 - view.w / 2) * k, oy = ((y0 + y1) / 2 - view.h / 2) * k;
    frame({ unitsH: U1, fx: ((rect.l + rect.r) / 2 - ox) / view.w, fy: ((rect.t + rect.b) / 2 - oy) / view.h });
  }
  return { renderer, scene, camera, mat, frame, fitTo, resize, project, render, view, key, target, LT };
}

// ---------- blocks ----------
const R = 0.075;
const H0 = R * 2 + 0.004;

// A rounded block whose height changes without stretching its bevels:
// the top half of the vertices moves, the bottom half stays.
export function makeBlock(world, w, d, h, { radius = R, castShadow = true } = {}) {
  const r = Math.min(radius, w / 2.2, d / 2.2);
  const h0 = r * 2 + 0.004;
  const geo = new RoundedBoxGeometry(w, h0, d, 4, r);
  const pos = geo.attributes.position;
  const base = Float32Array.from(pos.array);
  const mesh = new Mesh(geo, world.mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const g = new Group();
  g.add(mesh);
  g.userData = { mesh, base, h0, w, d, h: -1 };
  setHeight(g, h);
  return g;
}

export function setHeight(g, h) {
  const u = g.userData;
  if (Math.abs(u.h - h) < 1e-5) return;
  const a = u.mesh.geometry.attributes.position.array;
  const dy = (h - u.h0) / 2;
  for (let i = 1; i < a.length; i += 3) a[i] = u.base[i] + (u.base[i] > 0 ? dy : -dy);
  u.mesh.geometry.attributes.position.needsUpdate = true;
  u.mesh.position.y = h / 2;
  u.h = h;
}

// Soft contact shadow under a block, a blurred dark ellipse on the field.
let blobTex = null;
function getBlobTex() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.45, 'rgba(0,0,0,.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  blobTex = new CanvasTexture(c);
  return blobTex;
}
export function makeBlob(w, d, opacity = 0.55) {
  const m = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: getBlobTex(), color: new Color(COL.shadow), transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.scale.set(w * 1.35, d * 1.35, 1);
  m.position.y = 0.003;
  m.renderOrder = 1;
  m.userData.base = opacity;
  return m;
}

// ---------- printed type ----------
// Tags and words are canvas textures on planes that sit on a face and take the face's light,
// so they read as printed on the block, not floating over it.
export function textTexture(lines, { font = '500 64px "Geist Mono"', color = COL.ink, box = true, pad = 22, lineGap = 1.15, boxColor = COL.ink, fill = null, align = 'left', letter = 0 } = {}) {
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  x.font = font;
  if ('letterSpacing' in x) x.letterSpacing = letter + 'px';
  const size = parseFloat(font.match(/(\d+)px/)[1]);
  const arr = Array.isArray(lines) ? lines : [lines];
  const tw = Math.max(...arr.map((l) => x.measureText(l).width));
  const lh = size * lineGap;
  const bw = Math.ceil(tw + pad * 2), bh = Math.ceil(lh * arr.length + pad * 1.2);
  c.width = bw + 8; c.height = bh + 8;
  const y = c.getContext('2d');
  y.font = font;
  if ('letterSpacing' in y) y.letterSpacing = letter + 'px';
  y.textBaseline = 'middle';
  if (fill) { y.fillStyle = fill; roundRect(y, 4, 4, bw, bh, 6); y.fill(); }
  if (box) { y.strokeStyle = boxColor; y.lineWidth = 3.5; roundRect(y, 4, 4, bw, bh, 6); y.stroke(); }
  y.fillStyle = color;
  arr.forEach((l, i) => {
    const lx = align === 'center' ? 4 + (bw - y.measureText(l).width) / 2 : 4 + pad;
    y.fillText(l, lx, 4 + pad * 0.6 + lh * (i + 0.5) + size * 0.04);
  });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return { tex: t, aspect: c.width / c.height, canvas: c };
}
function roundRect(x, X, Y, w, h, r) {
  x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
}

// A plane carrying a texture, height `hgt` in world units.
export function printPlane(tt, hgt, { lit = true, opacity = 1 } = {}) {
  const M = lit ? MeshStandardMaterial : MeshBasicMaterial;
  const mat = new M({ map: tt.tex, transparent: true, opacity, roughness: 0.95, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new Mesh(new PlaneGeometry(hgt * tt.aspect, hgt), mat);
  m.renderOrder = 2;
  return m;
}

// Tag on a block's front (+z) face, near the bottom-left corner. Text runs along +x.
export function tagOnFront(g, text, hgt = 0.2) {
  const tt = textTexture(text, { font: '500 56px "Geist Mono"', pad: 18 });
  const p = printPlane(tt, hgt);
  const u = g.userData;
  const w = hgt * tt.aspect;
  // left-aligned when the face has room, centred on narrow columns
  const x = w > u.w - 0.24 ? 0 : -u.w / 2 + 0.12 + w / 2;
  p.position.set(x, 0.1 + hgt / 2, u.d / 2 + 0.004);
  g.add(p);
  return p;
}
// Tag on the right (+x) face. Plane turned to face +x; text runs along -z.
export function tagOnSide(g, text, hgt = 0.2) {
  const tt = textTexture(text, { font: '500 56px "Geist Mono"', pad: 18 });
  const p = printPlane(tt, hgt);
  const u = g.userData;
  const w = hgt * tt.aspect;
  p.rotation.y = Math.PI / 2;
  p.position.set(u.w / 2 + 0.004, 0.1 + hgt / 2, u.d / 2 - 0.1 - w / 2);
  g.add(p);
  return p;
}

// Words on a slab's top face. Text runs along +x, its top edge toward -z.
export function topWord(text, maxW, maxD, { font = '600 220px "Geist"', letter = -8 } = {}) {
  const tt = textTexture(text, { font, box: false, pad: 10, letter, color: COL.ink });
  let hgt = Math.min(maxD, maxW / tt.aspect);
  const p = printPlane(tt, hgt);
  p.rotation.x = -Math.PI / 2;
  return { mesh: p, tt, w: hgt * tt.aspect, h: hgt };
}

export function plateMesh(w, d, t = 0.07) {
  const geo = new RoundedBoxGeometry(w, t, d, 3, 0.03);
  const m = new Mesh(geo, new MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, transparent: true, opacity: 0.38, depthWrite: false }));
  const e = new LineSegments(new EdgesGeometry(new RoundedBoxGeometry(w, t, d, 1, 0.001)), new LineBasicMaterial({ color: new Color(COL.ink), transparent: true, opacity: 0.55 }));
  const g = new Group();
  g.add(m, e);
  g.userData = { m, e };
  return g;
}

// Deterministic randomness so every render of a scene is the same.
export function rng(seed = 7) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Lay commits out in rows along x. Width follows SOL inside each row, every row the same length,
// so the blocks close into one rectangle when the gaps go.
export function layoutRows(commits, { rows = 3, L = 7.2, D = 1.0, gap = 0.14, rowGap = 0.16 } = {}) {
  const per = Math.ceil(commits.length / rows);
  const out = [];
  for (let r = 0; r < rows; r++) {
    const row = commits.slice(r * per, (r + 1) * per);
    if (!row.length) continue;
    const wt = (c) => Math.sqrt(c.sol) + (c.tag ? 0.6 : 0);   // tagged blocks get room for their tag
    const sum = row.reduce((a, c) => a + wt(c), 0);
    const avail = L - gap * (row.length - 1);
    let x = -L / 2;
    const z = (r - (rows - 1) / 2) * (D + rowGap);
    row.forEach((c, i) => {
      const w = avail * wt(c) / sum;
      out.push({ ...c, w, d: D, x: x + w / 2, z, row: r, col: i, gapX: gap, rowZ: r });
      x += w + gap;
    });
  }
  return out;
}
