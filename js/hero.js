// Hero loop: the window opens, wallets drop in at different heights, the close presses
// every block to one height, they fuse, ONE PRICE prints on the slab and the price rolls.
import {
  createWorld, makeBlock, setHeight, makeBlob, tagOnFront, topWord, plateMesh,
} from './world.js';
import { RoundedBoxGeometry, Mesh, Group, Vector3, Box3 } from '../vendor/three.module.js';

const ease = (t) => 1 - Math.pow(1 - t, 3.2);            // close to cubic-bezier(.22,1,.36,1)
const easeIn = (t) => t * t * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const seg = (t, a, b) => clamp((t - a) / (b - a));
// settle: overshoot +6%, back -2%, rest at 0
function settle(p) {
  if (p <= 0) return 0;
  if (p < 0.45) return 1.06 * ease(p / 0.45);
  if (p < 0.75) return 1.06 - 0.08 * easeInOut((p - 0.45) / 0.3);
  return 0.98 + 0.02 * easeInOut((p - 0.75) / 0.25);
}

export const T = {
  dropStart: 0.35, dropGap: 0.14, fall: 0.42, countEnd: 3.95,
  pressA: 4.0, pressB: 4.75, settleB: 5.3, closeA: 4.95, closeB: 5.35, fuse: 5.38,
  printA: 5.42, printB: 5.8, stamp: 6.15, lift: 9.15, end: 9.95,
};
export const HP = 0.95;          // the one height
export const D = 1.6, GAP = 0.05;   // one row of columns, one depth, so the fused slab is exact

// Model wallets for the loop (39 SOL from 22 wallets) plus you, in the order they stand in the
// row: the 7XK sniper first and tallest, the crowd low, you near the end. Labelled as a model.
export function heroCommits(mine = 1) {
  const row = [
    { sol: 7.0, tag: '7XK…3F' }, { sol: 0.5 }, { sol: 2.5 }, { sol: 0.3 }, { sol: 1.2 }, { sol: 4.0 },
    { sol: 0.8 }, { sol: 0.4 }, { sol: 2.0 }, { sol: 1.0, tag: 'DEV' }, { sol: 1.8 }, { sol: 0.6 },
    { sol: 3.0 }, { sol: 0.9 }, { sol: 0.5 }, { sol: 2.4 }, { sol: 0.7 }, { sol: 1.5 },
    { sol: mine, tag: 'YOU', you: true }, { sol: 1.1 }, { sol: 3.2 }, { sol: 1.6 }, { sol: 2.0 },
  ];
  return row;
}
// height reads as SOL: the sniper towers, the crowd stays low
export const heightOf = (sol) => 0.36 + 0.5 * Math.pow(sol, 0.85);
const TOP_CAP = heightOf(7) + 0.1;   // the drop ceiling, in world units
const widthOf = (c) => (c.sol >= 6 ? 1.05 : c.tag ? 0.72 : 0.2 + 0.11 * Math.sqrt(c.sol));
// The row is turned so it runs nearly across the screen under the iso camera: a skyline
// you read left to right, its long front face square to the viewer. The light turns with it.
export const ROW_TURN = 0.5;   // about 29 deg: a three-quarter view, long face forward, ends still read
export const ROW_LIGHT = { kx: -3.8, kz: 5.5, flx: 3.9, fly: 2, flz: 9.3 };
export function rowLayout(list) {
  const ws = list.map(widthOf);
  const L = ws.reduce((a, b) => a + b, 0) + GAP * (list.length - 1);
  let x = -L / 2;
  const open = ws.map((w) => { const c = x + w / 2; x += w + GAP; return { x: c, w }; });
  // closed: the gaps are gone, every column stretched by the same factor, total length unchanged
  const k = L / (L - GAP * (list.length - 1));
  x = -L / 2;
  const closed = ws.map((w) => { const cw = w * k; const c = x + cw / 2; x += cw; return { x: c, w: cw }; });
  return { L, open, closed };
}

export async function startHero({ canvas, stage, overlay, onClose, onReset, getPrice, reduced }) {
  await Promise.all([
    document.fonts.load('500 56px "Geist Mono"'), document.fonts.load('600 220px "Geist"'),
  ]).catch(() => {});
  const world = createWorld(canvas, { light: ROW_LIGHT });
  const root = new Group();
  root.rotation.y = ROW_TURN;
  world.scene.add(root);
  const P = (x, y, z) => { const v = root.localToWorld(new Vector3(x, y, z)); return world.project(v.x, v.y, v.z); };
  const { scene } = world;
  let blocks = [], slab = null, word = null, plate = null, slabBlob = null;
  let windowMin = 15;
  let mine = 1;

  let L = 9;
  function build() {
    blocks.forEach((b) => { root.remove(b.g); root.remove(b.blob); b.g.userData.mesh.geometry.dispose(); });
    if (slab) { root.remove(slab); root.remove(slabBlob); root.remove(word.mesh); }
    if (plate) root.remove(plate);
    const list = heroCommits(mine);
    const lay = rowLayout(list);
    L = lay.L;
    blocks = list.map((c, i) => {
      const h0 = heightOf(c.sol);
      const o = lay.open[i];
      const g = makeBlock(world, o.w, D, h0);
      g.position.set(o.x, 0, 0);
      if (c.tag) tagOnFront(g, c.tag, c.sol >= 6 ? 0.27 : 0.3);
      const blob = makeBlob(o.w, D);
      blob.position.set(o.x, 0.003, 0);
      root.add(g, blob);
      return { g, blob, c, h0, o, cl: lay.closed[i], order: i, you: !!c.you };
    });
    // drop order: left to right, you land last
    const youIdx = blocks.findIndex((b) => b.you);
    let k = 0;
    blocks.forEach((b, i) => { if (i !== youIdx) b.order = k++; });
    blocks[youIdx].order = k;

    slab = new Mesh(new RoundedBoxGeometry(L, HP, D, 5, 0.075), world.mat);
    slab.castShadow = true; slab.receiveShadow = true;
    slab.position.set(0, HP / 2, 0);
    slab.visible = false;
    slabBlob = makeBlob(L, D, 0.6);
    slabBlob.visible = false;
    word = topWord('ONE PRICE', L * 0.84, D * 0.7);
    word.mesh.position.set(-L / 2 + 0.36 + word.w / 2, HP + 0.004, -0.02);
    word.mesh.visible = false;
    plate = plateMesh(L + 0.5, D + 0.5);
    plate.visible = false;
    root.add(slab, slabBlob, word.mesh, plate);
    blocks.forEach((b) => { b.g.visible = false; b.blob.visible = false; });
  }

  // ---------- layout ----------
  let anchors = {};
  function layout() {
    const w = stage.clientWidth, h = stage.clientHeight;
    world.resize(w, h);
    const phone = w < 760;
    // narrow phones: the scene box shrinks with the width (css), so keep the same pixels per unit and no empty band opens above the row
    if (phone) world.frame({ unitsH: 8.8 * Math.max(1, 390 / w) * (h / 284), fx: 0.5, fy: 0.58, cx: 0, cz: 0 });
    else if (w < 1180) world.frame({ unitsH: 13, fx: 0.33, fy: 0.84, cx: 0, cz: 0 });
    else world.frame({ unitsH: h < 780 ? 12 : 11, fx: w >= 1360 ? 0.41 : 0.355, fy: w >= 1360 ? 0.78 : 0.75, cx: 0, cz: 0 });
    anchors = {
      odo: P(-0.4, HP + 1.7, 0),
      tagWin: P(-L / 2, 3.9, -D / 2),
      counter: P(L / 2 + 0.2, 2.6, -D / 2),
      stamp: P(L / 2 - 1.2, 0.2, D / 2 + 0.05),
    };
    overlay.style.setProperty('--odo-x', anchors.odo.x + 'px');
    overlay.style.setProperty('--odo-y', anchors.odo.y + 'px');
    overlay.style.setProperty('--win-x', anchors.tagWin.x + 'px');
    overlay.style.setProperty('--win-y', anchors.tagWin.y + 'px');
    overlay.style.setProperty('--cnt-x', anchors.counter.x + 'px');
    overlay.style.setProperty('--cnt-y', anchors.counter.y + 'px');
    overlay.style.setProperty('--stamp-x', anchors.stamp.x + 'px');
    overlay.style.setProperty('--stamp-y', anchors.stamp.y + 'px');
  }

  // ---------- DOM overlay ----------
  const elWin = document.querySelector('[data-win]');
  const elWinLabel = document.querySelector('[data-win-label]');
  const elWinTime = document.querySelector('[data-win-time]');
  const elCount = document.querySelector('[data-count]');
  const elChips = document.querySelector('[data-chips]');
  const elOdo = overlay.querySelector('[data-odo]');
  const elStamp = overlay.querySelector('[data-stamp]');
  let lastCount = -1, lastSec = -1, lastClosed = null, closedFired = false, odoState = 0, stampState = 0;

  function fmtClock(s) {
    s = Math.max(0, Math.ceil(s));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  // ---------- timeline ----------
  function pose(t) {
    // window countdown
    const total = windowMin * 60;
    // the clock hits 00:00 as the press levels the row, so "closed" never shows over uneven columns
    const left = total * (1 - seg(t, 0.2, T.pressB));
    const sec = Math.ceil(left);
    const closed = t >= T.pressB;
    if (sec !== lastSec || closed !== lastClosed) {
      lastSec = sec; lastClosed = closed;
      elWinTime.textContent = fmtClock(left);
      elWinLabel.textContent = closed ? 'Window closed' : 'Window open';
      elWin.classList.toggle('is-closed', closed);
    }
    let landed = 0;
    const plateY = t < T.pressA ? 99 : HP + (3.3 - HP) * (1 - easeInOut(seg(t, T.pressA, T.pressB)));
    const settleP = seg(t, T.pressB, T.settleB);
    const closeP = ease(seg(t, T.closeA, T.closeB));
    const fused = t >= T.fuse && t < T.lift + 0.7;
    const liftP = easeIn(seg(t, T.lift, T.lift + 0.6));
    for (const b of blocks) {
      const ta = T.dropStart + b.order * T.dropGap;
      const fp = seg(t, ta, ta + T.fall);
      const vis = t >= ta && !fused && t < T.lift;
      b.g.visible = vis;
      b.blob.visible = t >= ta && !fused && t < T.lift;
      if (!vis && !(fused)) { b.blob.visible = false; continue; }
      if (fp >= 1) landed++;
      // height: random, squeezed by the plate, then settled to the one height
      let h = b.h0;
      if (t >= T.pressA) h = Math.min(h, plateY);
      if (t >= T.pressB) {
        if (b.h0 > HP) h = HP * (1 + 0.05 * Math.sin(settleP * Math.PI) * (1 - settleP));
        else h = b.h0 + (HP - b.h0) * settle(settleP);
      }
      setHeight(b.g, Math.max(0.12, h));
      // fall from above with gravity, squash on landing
      const grow = 0.6 + 0.4 * ease(Math.min(1, fp * 2.5));
      // short drop, capped: no falling block ever rises above the tallest resting column
      const y = fp < 1 ? Math.min((1 - easeIn(fp)) * 2.2, Math.max(0, TOP_CAP - b.h0 * grow)) : 0;
      b.g.userData.mesh.castShadow = y < 0.9;   // no detached shadows while a block is high in the air
      // arrive fast, settle long: a damped squash over half a second
      const sq = seg(t, ta + T.fall, ta + T.fall + 0.55);
      const s = fp >= 1 && sq < 1 ? Math.sin(sq * Math.PI * 2.2) * Math.pow(1 - sq, 2.2) : 0;
      // squash stays inside the column's own gap: never touches a neighbour
      b.g.scale.set(1 + 0.025 * s, (1 - 0.12 * s) * grow, 1 + 0.025 * s);
      // close the gaps: widen the mesh only, so the printed tag keeps its shape
      b.g.userData.mesh.scale.x = 1 + (b.cl.w / b.o.w - 1) * closeP;
      b.g.position.set(b.o.x + (b.cl.x - b.o.x) * closeP, y, 0);
      b.blob.position.set(b.g.position.x, 0.003, b.g.position.z);
      b.blob.material.opacity = b.blob.userData.base * (0.25 + 0.75 * (fp < 1 ? easeIn(fp) : 1));
    }
    // plate
    // no visible plate: the blocks press themselves to one height (a translucent sheet read cheap)
    plate.visible = false;
    if (plate.visible) {
      const up = ease(seg(t, T.settleB - 0.05, T.settleB + 0.55));
      plate.position.set(0, plateY + 0.035 + up * 3, 0);
      plate.userData.m.material.opacity = 0.38 * (1 - up);
      plate.userData.e.material.opacity = 0.55 * (1 - up);
    }
    // idle drift during the hold: the key light swings a few degrees so nothing stops dead
    const hold = seg(t, T.fuse, T.lift + 0.6);
    const sw = Math.sin(hold * Math.PI) * 1.6;
    world.key.position.set(world.target.x + world.LT.kx + sw, world.LT.ky, world.target.z + world.LT.kz - sw * 1.4);
    // fused slab and the printed word
    slab.visible = fused; slabBlob.visible = fused;
    word.mesh.visible = fused && t >= T.printA;
    // exit: the slab sinks flat into the field (never rises through the copy), then the next opening drops in
    const k = Math.max(0.001, 1 - liftP);
    slab.scale.y = k;
    slab.position.y = (HP / 2) * k;
    word.mesh.position.y = HP * k + 0.004;
    word.mesh.visible = word.mesh.visible && liftP < 0.5;
    slabBlob.material.opacity = 0.6 * (1 - liftP);
    const ly = 0;
    if (fused) for (const b of blocks) {
      // tags ride on the slab front: keep the front-row groups visible, hide their meshes
      if (b.c.tag) { b.g.visible = liftP < 0.3; b.g.userData.mesh.visible = false; b.g.position.y = ly; }
    }
    if (!fused) for (const b of blocks) b.g.userData.mesh.visible = true;
    if (word.mesh.visible) {
      const p = seg(t, T.printA, T.printB);
      word.mesh.material.opacity = p < 1 ? (p > 0 ? 0.35 + 0.65 * Math.round(p * 6) / 6 : 0) : 1;
    }
    // counter and chips
    if (landed !== lastCount) {
      lastCount = landed;
      elCount.textContent = String(landed);
      const chips = elChips.children;
      for (let i = 0; i < chips.length; i++) chips[i].classList.toggle('on', i < Math.min(landed, chips.length));
    }
    // close events, odometer, stamp
    if (t >= T.printA && !closedFired && t < T.lift) { closedFired = true; onClose && onClose(); odo(true); }
    if (t >= T.stamp && t < T.lift && stampState === 0) { stampState = 1; elStamp.classList.add('in'); }
    if (t >= T.lift && stampState === 1) { stampState = 2; elStamp.classList.remove('in'); odo(false); }
    if (t < T.printA && closedFired) { closedFired = false; stampState = 0; elStamp.classList.remove('in'); odo(false); onReset && onReset(); }
  }

  function odo(on) {
    elOdo.classList.toggle('is-set', on);
    if (on) elOdo.dispatchEvent(new CustomEvent('odo:set', { detail: getPrice() }));
    else elOdo.dispatchEvent(new CustomEvent('odo:clear'));
  }

  // ---------- run ----------
  let t = 0, last = 0, playing = !reduced, visible = true, raf = 0;
  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (playing) {
      t += dt;
      if (t >= T.end) { t = 0; lastSec = -1; }
    }
    pose(t);
    world.render();
    if (playing && visible) raf = requestAnimationFrame(tick);
  }
  function kick() { if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(tick); } }

  build();
  layout();
  // first paint is already mid-opening: most columns are standing, the rest are landing
  t = reduced ? 7.2 : 2.6;
  pose(t); world.render();
  if (reduced) { closedFired = false; pose(t); }
  kick();

  new ResizeObserver(() => { layout(); kick(); if (!playing) { pose(t); world.render(); } }).observe(stage);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }, { threshold: 0.02 }).observe(stage);

  return {
    get playing() { return playing; },
    play() { playing = true; kick(); },
    pause() { playing = false; },
    setWindow(min) { windowMin = min; lastSec = -1; if (!playing) { pose(t); world.render(); } },
    commit(sol) {
      mine = sol; build(); t = 0; lastSec = -1; lastCount = -1; closedFired = false; stampState = 0;
      elStamp.classList.remove('in'); odo(false); onReset && onReset();
      if (reduced) { t = 7.2; } pose(t); world.render(); kick();
    },
    rerender() { pose(t); world.render(); },
    seek(s) { t = s; pose(t); world.render(); },
    // QA: on-screen box of everything drawn (columns, slab), in canvas pixels
    probeBox() {
      const bx = new Box3(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const meshes = blocks.filter((b) => b.g.visible).map((b) => b.g.userData.mesh);
      if (slab && slab.visible) meshes.push(slab);
      for (const m of meshes) {
        bx.setFromObject(m, true);   // precise: the columns' vertices move as they press
        for (const x of [bx.min.x, bx.max.x]) for (const y of [bx.min.y, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) {
          const q = world.project(x, y, z); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
        }
      }
      return { x0, y0, x1, y1 };
    },
    // QA: the exact silhouette bounds (every vertex projected), for tight gap checks
    probeVerts() {
      const v = new Vector3(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const meshes = blocks.filter((b) => b.g.visible).map((b) => b.g.userData.mesh);
      if (slab && slab.visible) meshes.push(slab);
      for (const m of meshes) {
        m.updateMatrixWorld(true);
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          const q = world.project(v.x, v.y, v.z); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
        }
      }
      return { x0, y0, x1, y1 };
    },
    // QA: highest on-screen point of any visible block, in canvas pixels
    probeTop() {
      let top = Infinity; const bx = new Box3();
      for (const b of blocks) {
        if (!b.g.visible) continue;
        bx.setFromObject(b.g.userData.mesh);
        for (const x of [bx.min.x, bx.max.x]) for (const z of [bx.min.z, bx.max.z]) top = Math.min(top, world.project(x, bx.max.y, z).y);
      }
      return top;
    },
  };
}
