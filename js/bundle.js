// Bundling, live: the same 5 SOL block cut into N wallets. Same footprint, same height, same total.
import { createWorld, makeBlock, makeBlob } from './world.js';
import { Group, Vector3 } from '../vendor/three.module.js';

const BW = 2.6, BD = 1.7, BH = 1.3, GAP = 0.07;

// rows chosen so pieces stay near square; each row splits its width evenly, so the volume is exact
function cut(n) {
  const rows = Math.max(1, Math.min(n, Math.floor(Math.sqrt((n * BD) / BW))));
  const per = Array.from({ length: rows }, (_, r) => Math.floor(n / rows) + (r < n % rows ? 1 : 0));
  const out = [];
  const d = BD / rows;
  per.forEach((k, r) => {
    const w = BW / k;
    for (let i = 0; i < k; i++) out.push({ x: -BW / 2 + w * (i + 0.5), z: -BD / 2 + d * (r + 0.5), w, d });
  });
  return out;
}

export async function startBundle({ canvas, stage, reduced }) {
  const world = createWorld(canvas);
  // its own camera angle: the block turned the other way from the hero row, seen closer
  const G = new Group();
  G.rotation.y = -0.62;
  world.scene.add(G);
  const blob = makeBlob(BW + 0.1, BD + 0.1, 0.6);
  blob.position.y = 0.003;
  G.add(blob);
  G.updateMatrixWorld(true);
  const pts = [];
  for (const x of [-BW / 2 - 0.1, BW / 2 + 0.35]) for (const y of [0, BH]) for (const z of [-BD / 2 - 0.1, BD / 2 + 0.35]) pts.push(G.localToWorld(new Vector3(x, y, z)));
  let pieces = [];
  let raf = 0;
  const frame = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    world.resize(w, h);
    // fill the tile: the block and its shadow sit centred, the caption keeps the bottom band
    world.fitTo(pts, { l: w * 0.14, r: w * 0.86, t: h * 0.12, b: h * 0.82 });
    world.render();
  };
  function place(k) {
    // k: 0 = one solid block, 1 = cut apart by the gap
    for (const p of pieces) {
      const sx = Math.max(0.05, (p.c.w - GAP * k) / p.c.w), sz = Math.max(0.05, (p.c.d - GAP * k) / p.c.d);
      p.g.scale.set(sx, 1, sz);
    }
    world.render();
  }
  function set(n) {
    for (const p of pieces) { G.remove(p.g); p.g.userData.mesh.geometry.dispose(); }
    pieces = cut(n).map((c) => {
      const g = makeBlock(world, c.w, c.d, BH, { radius: Math.min(0.06, c.w * 0.3, c.d * 0.3) });
      g.position.set(c.x, 0, c.z);
      G.add(g);
      return { g, c };
    });
    cancelAnimationFrame(raf);
    if (reduced || n === 1) { place(n === 1 ? 0 : 1); return; }
    // the block cracks along its new seams: 0 to the full gap in 260ms
    const t0 = performance.now();
    const step = (now) => {
      const f = Math.min(1, (now - t0) / 260);
      place(1 - Math.pow(1 - f, 3));
      if (f < 1) raf = requestAnimationFrame(step);
    };
    place(0);
    raf = requestAnimationFrame(step);
  }
  new ResizeObserver(frame).observe(stage);
  frame();
  return { set };
}
