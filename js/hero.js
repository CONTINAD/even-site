// Hero loop: the window opens, wallets drop in at different heights, the close presses
// every block to one height, they fuse, ONE PRICE prints on the slab and the price rolls.
import {
  createWorld, makeBlock, setHeight, makeBlob, tagOnFront, topWord, plateMesh, rng, layoutRows, COL,
} from './world.js';
import { RoundedBoxGeometry, Mesh } from '../vendor/three.module.js';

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
  dropStart: 0.35, dropGap: 0.15, fall: 0.42, countEnd: 3.95,
  pressA: 4.0, pressB: 4.75, settleB: 5.3, closeA: 4.95, closeB: 5.35, fuse: 5.38,
  printA: 5.42, printB: 5.8, stamp: 6.15, lift: 9.15, end: 9.95,
};
const HP = 0.95;          // the one height
const L = 7.6, D = 1.05, GAP = 0.14, RG = 0.16, ROWS = 3;
const SDEP = ROWS * D + (ROWS - 1) * RG, DC = SDEP / ROWS;   // closed rows fill the same depth

// Model wallets for the loop (39 SOL from 22 wallets) plus you. Labelled as a model on the page.
export function heroCommits(mine = 1) {
  const back = [2.0, 0.5, 1.2, 0.8, 3.0, 0.4, 1.5, 0.6];
  const mid = [0.9, 2.5, 0.3, 1.8, 0.7, 4.0, 1.1, 0.5];
  const front = [
    { sol: 7.0, tag: '7XK…3F' }, { sol: 2.4 }, { sol: 1.0, tag: 'DEV' }, { sol: 3.2 },
    { sol: mine, tag: 'YOU', you: true }, { sol: 1.6 }, { sol: 2.0 },
  ];
  return [...back.map((sol) => ({ sol })), ...mid.map((sol) => ({ sol })), ...front];
}

export async function startHero({ canvas, stage, overlay, onClose, onReset, getPrice, reduced }) {
  await Promise.all([
    document.fonts.load('500 56px "Geist Mono"'), document.fonts.load('600 220px "Geist"'),
  ]).catch(() => {});
  const world = createWorld(canvas);
  const { scene } = world;
  let blocks = [], slab = null, word = null, plate = null, slabBlob = null;
  let windowMin = 15;
  let mine = 1;

  function build() {
    blocks.forEach((b) => { scene.remove(b.g); scene.remove(b.blob); b.g.userData.mesh.geometry.dispose(); });
    if (slab) { scene.remove(slab); scene.remove(slabBlob); scene.remove(word.mesh); }
    if (plate) scene.remove(plate);
    const r = rng(11);
    const lay = layoutRows(heroCommits(mine), { rows: ROWS, L, D, gap: GAP, rowGap: RG });
    // closed layout: no gaps, every row exactly L long
    const closed = layoutRows(heroCommits(mine), { rows: ROWS, L, D: DC, gap: 0, rowGap: 0 });
    blocks = lay.map((c, i) => {
      const h0 = c.sol >= 6 ? 2.7 : c.tag ? 1.25 + r() * 1.2 : 0.45 + r() * 2.3;
      const g = makeBlock(world, c.w, c.d, h0);
      g.position.set(c.x, 0, c.z);
      if (c.tag) tagOnFront(g, c.tag, 0.38);
      const blob = makeBlob(c.w, c.d);
      blob.position.set(c.x, 0.003, c.z);
      scene.add(g, blob);
      return { g, blob, c, h0, cl: closed[i], order: i, you: !!c.you };
    });
    // drop order: interleave rows so the field fills evenly, you land last
    const order = blocks.map((b, i) => i).sort((a, b) => (blocks[a].c.col * 3 + blocks[a].c.row) - (blocks[b].c.col * 3 + blocks[b].c.row));
    const youIdx = blocks.findIndex((b) => b.you);
    order.splice(order.indexOf(youIdx), 1); order.push(youIdx);
    order.forEach((bi, k) => { blocks[bi].order = k; });

    const SW = L, SD = SDEP;
    slab = new Mesh(new RoundedBoxGeometry(SW, HP, SD, 5, 0.075), world.mat);
    slab.castShadow = true; slab.receiveShadow = true;
    slab.position.set(0, HP / 2, 0);
    slab.visible = false;
    slabBlob = makeBlob(SW, SD, 0.6);
    slabBlob.visible = false;
    word = topWord('ONE PRICE', SW * 0.82, SD * 0.62);
    word.mesh.position.set(-SW / 2 + 0.32 + word.w / 2, HP + 0.004, -0.1);
    word.mesh.visible = false;
    plate = plateMesh(SW + 0.5, SD + 0.4);
    plate.visible = false;
    scene.add(slab, slabBlob, word.mesh, plate);
    blocks.forEach((b) => { b.g.visible = false; b.blob.visible = false; });
  }

  // ---------- layout ----------
  let anchors = {};
  function layout() {
    const w = stage.clientWidth, h = stage.clientHeight;
    world.resize(w, h);
    const phone = w < 760;
    if (phone) world.frame({ unitsH: 10.6, fx: 0.5, fy: 0.56, cx: 0, cz: 0 });
    else if (w < 1180) world.frame({ unitsH: 14, fx: 0.33, fy: 0.78, cx: 0, cz: 0 });
    else world.frame({ unitsH: h < 780 ? 13.2 : 12, fx: 0.37, fy: 0.75, cx: 0, cz: 0 });
    const SD = ROWS * D + (ROWS - 1) * RG;
    anchors = {
      odo: world.project(0.4, HP + 2.25, -0.4),
      tagWin: world.project(-L / 2, 3.9, -SD / 2),
      counter: world.project(L / 2 + 0.2, 2.6, -SD / 2),
      stamp: world.project(L / 2 - 0.6, HP, SD / 2 + 0.2),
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
  let lastCount = -1, lastSec = -1, closedFired = false, odoState = 0, stampState = 0;

  function fmtClock(s) {
    s = Math.max(0, Math.ceil(s));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  // ---------- timeline ----------
  function pose(t) {
    // window countdown
    const total = windowMin * 60;
    const left = total * (1 - seg(t, 0.2, T.countEnd));
    const sec = Math.ceil(left);
    if (sec !== lastSec) {
      lastSec = sec;
      elWinTime.textContent = fmtClock(left);
      const closed = t >= T.countEnd;
      elWinLabel.textContent = closed ? 'Window closed' : 'Window open';
      elWin.classList.toggle('is-closed', closed);
    }
    let landed = 0;
    const plateY = t < T.pressA ? 99 : HP + (4.4 - HP) * (1 - easeInOut(seg(t, T.pressA, T.pressB)));
    const settleP = seg(t, T.pressB, T.settleB);
    const closeP = ease(seg(t, T.closeA, T.closeB));
    const fused = t >= T.fuse && t < T.lift + 0.7;
    const liftP = easeIn(seg(t, T.lift, T.lift + 0.6));
    for (const b of blocks) {
      const ta = T.dropStart + b.order * T.dropGap;
      const fp = seg(t, ta, ta + T.fall);
      const vis = t >= ta && !fused && t < T.end;
      b.g.visible = vis;
      b.blob.visible = t >= ta && !fused && t < T.end;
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
      const y = fp < 1 ? (1 - easeIn(fp)) * 2.2 : 0;     // short drop: blocks never cross the headline
      b.g.userData.mesh.castShadow = y < 0.9;   // no detached shadows while a block is high in the air
      // arrive fast, settle long: a damped squash over half a second
      const sq = seg(t, ta + T.fall, ta + T.fall + 0.55);
      const s = fp >= 1 && sq < 1 ? Math.sin(sq * Math.PI * 2.2) * Math.pow(1 - sq, 2.2) : 0;
      const grow = 0.55 + 0.45 * ease(Math.min(1, fp * 2.5));
      b.g.scale.set((1 + 0.06 * s) * grow, (1 - 0.12 * s) * grow, (1 + 0.06 * s) * grow);
      // close the gaps
      const sx = 1 + (b.cl.w / b.c.w - 1) * closeP;
      const sz = 1 + (DC / D - 1) * closeP;
      b.g.scale.x *= sx; b.g.scale.z *= sz;
      b.g.position.set(b.c.x + (b.cl.x - b.c.x) * closeP, y, b.c.z + (b.cl.z - b.c.z) * closeP);
      b.blob.position.set(b.g.position.x, 0.003, b.g.position.z);
      b.blob.material.opacity = b.blob.userData.base * (0.25 + 0.75 * (fp < 1 ? easeIn(fp) : 1));
    }
    // plate
    plate.visible = t >= T.pressA && t < T.settleB + 0.6;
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
    const ly = liftP * 9;
    slab.position.y = HP / 2 + ly;
    word.mesh.position.y = HP + 0.004 + ly;
    slabBlob.material.opacity = 0.6 * (1 - liftP);
    if (fused) for (const b of blocks) {
      // tags ride on the slab front: keep the front-row groups visible, hide their meshes
      if (b.c.tag) { b.g.visible = true; b.g.userData.mesh.visible = false; b.g.position.y = ly; }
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
  if (reduced) t = 7.2;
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
  };
}
