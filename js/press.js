// The "Hold it." payoff: the fused ONE PRICE slab with one slot open. Your block drops into it.
import { createWorld, makeBlock, makeBlob, tagOnFront, topWord } from './world.js';
import { HP, D, ROW_TURN, ROW_LIGHT, heroCommits, rowLayout } from './hero.js';
import { Group, Vector3 } from '../vendor/three.module.js';

const easeIn = (x) => x * x * x;
const DROP = 1.3;

// Builds the slab in two pieces around your slot. Shared with the studio bake.
export function buildPress(world) {
  const root = new Group();
  root.rotation.y = ROW_TURN;
  world.scene.add(root);
  const list = heroCommits(1);
  const lay = rowLayout(list);
  const L = lay.L;
  const yi = list.findIndex((c) => c.you);
  const slot = lay.closed[yi];
  const x0 = -L / 2, x1 = slot.x - slot.w / 2, x2 = slot.x + slot.w / 2, x3 = L / 2;
  const left = makeBlock(world, x1 - x0, D, HP);
  left.position.set((x0 + x1) / 2, 0, 0);
  const right = makeBlock(world, x3 - x2, D, HP);
  right.position.set((x2 + x3) / 2, 0, 0);
  const word = topWord('ONE PRICE', (x1 - x0) * 0.86, D * 0.7);
  word.mesh.position.set(x0 + 0.36 + word.w / 2, HP + 0.004, -0.02);
  word.mesh.material.opacity = 1;
  const lb = makeBlob(x1 - x0, D, 0.6); lb.position.set(left.position.x, 0.003, 0);
  const rb = makeBlob(x3 - x2, D, 0.6); rb.position.set(right.position.x, 0.003, 0);
  const you = makeBlock(world, slot.w, D, HP);
  tagOnFront(you, 'YOU', 0.3);
  you.position.set(slot.x, 0, 0);
  const yb = makeBlob(slot.w, D, 0.6); yb.position.set(slot.x, 0.003, 0);
  root.add(left, right, word.mesh, lb, rb, you, yb);
  // the box the camera must always hold: the slab plus a margin for its shadow
  root.updateMatrixWorld(true);
  const pts = [];
  for (const x of [-L / 2 - 0.15, L / 2 + 0.7]) for (const y of [0, HP]) for (const z of [-D / 2 - 0.2, D / 2 + 0.4]) pts.push(root.localToWorld(new Vector3(x, y, z)));
  return { root, you, yb, L, pts };
}

// slab and shadow fit under the odometer with a margin on every side
export function framePress(world, P, w, h, s = 1) {
  const phone = w / s < 600;
  const top = (phone ? 112 : 136) * s, m = (phone ? 16 : 24) * s;
  world.fitTo(P.pts, { l: m, r: w - m, t: top, b: h - m });
}

export async function startPress({ canvas, stage, reduced }) {
  const world = createWorld(canvas, { light: ROW_LIGHT });
  const P = buildPress(world);
  const frame = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    world.resize(w, h);
    framePress(world, P, w, h);
    world.render();
    // the stamp is pinned to the slab's front face, left of the ONE PRICE end
    const v = P.root.localToWorld(new Vector3(-P.L / 2 + 1.9, HP * 0.5, D / 2));
    const q = world.project(v.x, v.y, v.z);
    stage.style.setProperty('--sx', q.x.toFixed(1) + 'px');
    stage.style.setProperty('--sy', q.y.toFixed(1) + 'px');
  };
  // empty slot at rest
  const set = (y, vis) => { P.you.visible = vis; P.you.position.y = y; P.yb.visible = vis; P.yb.material.opacity = vis ? 0.6 * Math.min(1, 1 - y / DROP) : 0; };
  set(DROP, false);
  new ResizeObserver(frame).observe(stage);
  frame();
  let raf = 0;
  return {
    // drop your block into the slot; done() fires as it lands
    drop(done) {
      cancelAnimationFrame(raf);
      if (reduced) { set(0, true); P.you.scale.set(1, 1, 1); world.render(); done && done(); return; }
      const t0 = performance.now();
      let landed = false;
      const step = (now) => {
        const t = (now - t0) / 1000;
        const f = Math.min(1, t / 0.42);
        set(DROP * (1 - easeIn(f)), true);
        // a damped squash after landing, inside the slot
        const sq = Math.min(1, Math.max(0, (t - 0.42) / 0.5));
        const s = f >= 1 && sq < 1 ? Math.sin(sq * Math.PI * 2.2) * Math.pow(1 - sq, 2.2) : 0;
        P.you.scale.set(1, 1 - 0.1 * s, 1);
        world.render();
        if (f >= 1 && !landed) { landed = true; done && done(); }
        if (sq < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    },
    reset() { cancelAnimationFrame(raf); set(DROP, false); P.you.scale.set(1, 1, 1); world.render(); },
  };
}
