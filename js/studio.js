// Bakes the site's plates from the same world the hero runs: same camera, light and material.
import { createWorld, makeBlock, makeBlob, tagOnFront, topWord, textTexture, printPlane, rng, layoutRows, COL } from './world.js';
import { heroCommits } from './hero.js';
import { RoundedBoxGeometry, Mesh } from '../vendor/three.module.js';

const q = new URLSearchParams(location.search);
const scene = q.get('scene') || 'uneven';
const W = +(q.get('w') || 2200), H = +(q.get('h') || 1240);
const canvas = document.getElementById('c');
canvas.style.width = W + 'px'; canvas.style.height = H + 'px';

await Promise.all([document.fonts.load('500 56px "Geist Mono"'), document.fonts.load('600 220px "Geist"'), document.fonts.load('600 66px "Geist"')]);
const world = createWorld(canvas, { background: COL.field, dpr: 1, preserve: true, light: q.get('light') ? JSON.parse(q.get('light')) : undefined });
world.resize(W, H);
const S = world.scene;

const HP = 0.95, L = 7.6, D = 1.05, RG = 0.16, ROWS = 3;
function groundWord(text, hgt, { x = 0, z = 0, color = COL.paper, font = '600 120px "Geist"', box = false, mono = false } = {}) {
  const tt = textTexture(text, { font: mono ? '500 64px "Geist Mono"' : font, box, color, boxColor: color, pad: mono ? 20 : 6, letter: mono ? 2 : -4 });
  const p = printPlane(tt, hgt, { lit: false });
  p.rotation.x = -Math.PI / 2;
  p.position.set(x + hgt * tt.aspect / 2, 0.006, z);
  S.add(p);
  return p;
}

function blocksScene(even) {
  const r = rng(11);
  const lay = layoutRows(heroCommits(1), { rows: ROWS, L, D, gap: 0.14, rowGap: RG });
  if (!even) {
    lay.forEach((c) => {
      const h = c.sol >= 6 ? 3.3 : c.tag ? 1.25 + r() * 1.2 : 0.45 + r() * 2.3;
      const g = makeBlock(world, c.w, c.d, h);
      g.position.set(c.x, 0, c.z);
      if (c.tag) tagOnFront(g, c.tag, 0.45);
      const b = makeBlob(c.w, c.d); b.position.set(c.x, 0.003, c.z);
      S.add(g, b);
    });
  } else {
    const SD = ROWS * D + (ROWS - 1) * RG;
    const slab = new Mesh(new RoundedBoxGeometry(L, HP, SD, 5, 0.075), world.mat);
    slab.castShadow = slab.receiveShadow = true;
    slab.position.set(0, HP / 2, 0);
    const b = makeBlob(L, SD, 0.6);
    const w = topWord('ONE PRICE', L * 0.82, SD * 0.62);
    w.mesh.position.set(-L / 2 + 0.32 + w.w / 2, HP + 0.004, -0.1);
    S.add(slab, b, w.mesh);
    const closed = layoutRows(heroCommits(1), { rows: ROWS, L, D: SD / ROWS, gap: 0, rowGap: 0 });
    closed.forEach((c) => {
      if (!c.tag) return;
      const g = makeBlock(world, c.w, c.d, HP);
      g.userData.mesh.visible = false;
      g.position.set(c.x, 0, c.z);
      tagOnFront(g, c.tag, 0.45);
      S.add(g);
    });
  }
}

if (scene === 'uneven' || scene === 'even') {
  world.frame({ unitsH: 10.2, fx: 0.6, fy: 0.66 });
  blocksScene(scene === 'even');
}
if (scene === 'hero-still' || scene === 'share') {
  if (scene === 'share') world.frame({ unitsH: 8.6, fx: 0.73, fy: 0.6 });
  else world.frame({ unitsH: 12, fx: 0.37, fy: 0.75 });
  blocksScene(true);
}
if (scene === 'bundle') {
  world.frame({ unitsH: 5.4, fx: 0.5, fy: 0.58 });
  const BW = 2.6, BD = 1.7, BH = 1.3;
  const one = makeBlock(world, BW, BD, BH);
  one.position.set(-1.9, 0, 0);
  const b0 = makeBlob(BW, BD); b0.position.set(-1.9, 0.003, 0);
  S.add(one, b0);
  const nx = 10, nz = 5, g = 0.05;
  const cw = (BW - g * (nx - 1)) / nx, cd = (BD - g * (nz - 1)) / nz;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const c = makeBlock(world, cw, cd, BH, { radius: 0.035 });
    c.position.set(1.9 - BW / 2 + cw / 2 + i * (cw + g), 0, -BD / 2 + cd / 2 + k * (cd + g));
    S.add(c);
  }
  const b1 = makeBlob(BW, BD); b1.position.set(1.9, 0.003, 0); S.add(b1);
  groundWord('1 WALLET', 0.34, { x: -1.9 - BW / 2, z: BD / 2 + 0.42, mono: true, box: true });
  groundWord('50 WALLETS', 0.34, { x: 1.9 - BW / 2, z: BD / 2 + 0.42, mono: true, box: true });
}
if (scene === 'vest') {
  world.frame({ unitsH: 5.6, fx: 0.5, fy: 0.66 });
  const n = 30, t = 0.062, gp = 0.026, BW = 1.7, BD = 1.7;
  for (let i = 0; i < n; i++) {
    const c = makeBlock(world, BW, BD, t, { radius: 0.025 });
    c.position.set(0, i * (t + gp), 0);
    S.add(c);
  }
  const b = makeBlob(BW, BD); S.add(b);
  const tag = makeBlock(world, BW, BD, 0.001, { castShadow: false });
  tag.userData.mesh.visible = false;
  tag.position.set(0, 0.03, 0);
  tagOnFront(tag, ['DEV', '30 DAYS'], 0.42);
  S.add(tag);
}
if (scene === 'mark') {
  world.frame({ unitsH: 7.2, fx: 0.5, fy: 0.55 });
  const BL = 5.2, BW = 1.25, BH = 0.7, G = 0.95;
  [-(BW + G) / 2, (BW + G) / 2].forEach((z) => {
    const g = makeBlock(world, BL, BW, BH, { radius: 0.1 });
    g.position.set(0, 0, z);
    const b = makeBlob(BL, BW); b.position.set(0, 0.003, z);
    S.add(g, b);
  });
}
if (scene === 'share') {
  const ov = document.createElement('div');
  ov.className = 'share';
  ov.innerHTML = `<h1>Everyone opens at one price. <span>The dev too.</span></h1>
  <div class="url">even.fun</div>
  <div class="id"><svg viewBox="0 0 32 32"><g fill="#F4F3EE">${await fetch('assets/mark.svg').then((r) => r.text()).then((s) => s.match(/<g fill="#F4F3EE">(.*)<\/g>/)[1])}</g></svg>EVEN</div>`;
  document.body.appendChild(ov);
}
if (scene === 'probe') {
  world.frame({ unitsH: 5, fx: 0.5, fy: 0.6 });
  const c = makeBlock(world, 2, 2, 2); S.add(c);
}
world.render();
if (scene === 'probe') {
  const gl = world.renderer.getContext();
  const px = (x, y, z) => { const p = world.project(x, y, z); const b = new Uint8Array(4); gl.readPixels(Math.round(p.x), Math.round(H - p.y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return [...b].slice(0, 3); };
  document.body.dataset.probe = JSON.stringify({ top: px(0, 2, 0), left: px(0, 1, 1), right: px(1, 1, 0), field: px(-2.4, 0, -2.4) });
}
document.body.dataset.ready = '1';
