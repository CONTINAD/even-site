// Bakes the site's plates from the same world the hero runs: same camera, light and material.
import { createWorld, makeBlock, makeBlob, tagOnFront, topWord, textTexture, printPlane, rng, layoutRows, COL } from './world.js';
import { heroCommits, rowLayout, heightOf, HP, D, ROW_TURN, ROW_LIGHT } from './hero.js';
import { RoundedBoxGeometry, Mesh, Group } from '../vendor/three.module.js';
import { buildPress, framePress } from './press.js';

const q = new URLSearchParams(location.search);
const scene = q.get('scene') || 'uneven';
const W = +(q.get('w') || 2200), H = +(q.get('h') || 1240);
const canvas = document.getElementById('c');
canvas.style.width = W + 'px'; canvas.style.height = H + 'px';

await Promise.all([document.fonts.load('500 56px "Geist Mono"'), document.fonts.load('600 220px "Geist"'), document.fonts.load('600 66px "Geist"')]);
const rowScene = ['uneven', 'even', 'hero-still', 'share', 'press'].includes(scene);
const clear = scene.startsWith('mark-');
if (clear) document.documentElement.style.background = document.body.style.background = 'transparent';
const world = createWorld(canvas, { background: clear ? null : scene === 'press' ? '#0f6a3d' : COL.field, dpr: 1, preserve: true, light: q.get('light') ? JSON.parse(q.get('light')) : rowScene ? ROW_LIGHT : undefined });
world.resize(W, H);
const S = world.scene;

function groundWord(text, hgt, { x = 0, z = 0, color = COL.paper, font = '600 120px "Geist"', box = false, mono = false } = {}) {
  const tt = textTexture(text, { font: mono ? '500 64px "Geist Mono"' : font, box, color, boxColor: color, pad: mono ? 20 : 6, letter: mono ? 2 : -4 });
  const p = printPlane(tt, hgt, { lit: false });
  p.rotation.x = -Math.PI / 2;
  p.position.set(x + hgt * tt.aspect / 2, 0.006, z);
  S.add(p);
  return p;
}

function blocksScene(even) {
  const S = new Group();
  S.rotation.y = ROW_TURN;
  world.scene.add(S);
  const list = heroCommits(1);
  const lay = rowLayout(list);
  const L = lay.L;
  if (!even) {
    list.forEach((c, i) => {
      const o = lay.open[i];
      const g = makeBlock(world, o.w, D, heightOf(c.sol));
      g.position.set(o.x, 0, 0);
      if (c.tag) tagOnFront(g, c.tag, c.sol >= 6 ? 0.27 : 0.3);
      const b = makeBlob(o.w, D); b.position.set(o.x, 0.003, 0);
      S.add(g, b);
    });
  } else {
    const slab = new Mesh(new RoundedBoxGeometry(L, HP, D, 5, 0.075), world.mat);
    slab.castShadow = slab.receiveShadow = true;
    slab.position.set(0, HP / 2, 0);
    const b = makeBlob(L, D, 0.6);
    const w = topWord('ONE PRICE', L * 0.84, D * 0.7);
    // compare plate: the word sits at the slab's right end, so the wipe resting at 50% never cuts a letter
    const wx = scene === 'even' ? L / 2 - 0.36 - w.w / 2 : -L / 2 + 0.36 + w.w / 2;
    w.mesh.position.set(wx, HP + 0.004, -0.02);
    S.add(slab, b, w.mesh);
    list.forEach((c, i) => {
      if (!c.tag) return;
      const o = lay.open[i];
      const g = makeBlock(world, o.w, D, HP);
      g.userData.mesh.visible = false;
      g.position.set(lay.closed[i].x, 0, 0);
      tagOnFront(g, c.tag, c.sol >= 6 ? 0.27 : 0.3);
      S.add(g);
    });
  }
}

if (scene === 'uneven' || scene === 'even') {
  // both plates share one camera and one composition, so the wipe swaps uneven for even in place
  world.frame({ unitsH: 8.6, fx: 0.5, fy: 0.74 });
  blocksScene(scene === 'even');
}
if (scene === 'press') {
  framePress(world, buildPress(world), W, H, W / 940);
}
if (scene === 'hero-still' || scene === 'share') {
  if (scene === 'share') world.frame({ unitsH: 10.4, fx: 0.7, fy: 0.66 });
  else world.frame({ unitsH: 11, fx: 0.355, fy: 0.78 });
  blocksScene(scene === 'share');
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
// mark-a / mark-b: one bar each on a clear ground (shadow kept), same camera, so the end "=" snaps them in CSS
if (scene === 'mark' || clear) {
  world.frame({ unitsH: clear ? 7.4 : 7.2, fx: 0.5, fy: 0.55 });
  const BL = 5.2, BW = 1.25, BH = 0.7, G = 0.95;
  const zs = [-(BW + G) / 2, (BW + G) / 2];
  // the end "=" gets its own angle: turned so the bars run flatter across the frame than the hero row
  const M = new Group(); if (clear) M.rotation.y = 0.5; S.add(M);
  (scene === 'mark-a' ? [zs[0]] : scene === 'mark-b' ? [zs[1]] : zs).forEach((z) => {
    const g = makeBlock(world, BL, BW, BH, { radius: 0.1 });
    g.position.set(0, 0, z);
    const b = makeBlob(BL, BW); b.position.set(0, 0.003, z);
    M.add(g, b);
  });
}
if (scene === 'share') {
  const ov = document.createElement('div');
  ov.className = 'share';
  ov.innerHTML = `<h1>Everyone opens at one price. <span>The dev too.</span></h1>
  <div class="url">evenit.fun</div>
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
