import { settle, LANES, fmt } from './model.js';
import { odometer } from './odo.js';
import { initLaunch } from './launch.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduced) document.documentElement.classList.add('reduced');
document.documentElement.classList.add('ready');
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
if (!isMac) $$('[data-mod]').forEach((k) => { k.textContent = 'Ctrl'; });

// ---------- the model state, shared by every section ----------
const OTHERS = 39;           // the loop's 22 model wallets, dev and 7XK…3F included
const MIN_RAISE = 10;
const state = { lane: 'openings', mine: 1, wallets: 1 };
const run = () => settle({ total: OTHERS + state.mine, mine: state.mine, wallets: state.wallets, minRaise: MIN_RAISE });
const priceStr = () => fmt.perM(run().price);

// ---------- nav ----------
const nav = $('[data-nav]');
const hero = $('.hero');
const toned = $$('[data-tone]');
let navRaf = 0;
function navTone() {
  navRaf = 0;
  const y = nav.offsetHeight;
  let tone = 'green';
  for (const s of toned) { const r = s.getBoundingClientRect(); if (r.top <= y && r.bottom > y) { tone = s.dataset.tone; break; } }
  if (nav.dataset.tone !== tone) { nav.dataset.tone = tone; nav.classList.toggle('on-paper', tone === 'paper'); }
}
// a 1px observer line at the nav's bottom edge: the tone is re-read only when a section crosses it
let navIO = null;
function watchNavLine() {
  if (navIO) navIO.disconnect();
  const y = nav.offsetHeight;
  navIO = new IntersectionObserver(() => { if (!navRaf) navRaf = requestAnimationFrame(navTone); },
    { rootMargin: `-${y}px 0px -${Math.max(0, innerHeight - y - 1)}px 0px`, threshold: 0 });
  toned.forEach((s) => navIO.observe(s));
  navTone();
}
let navRz = 0;
addEventListener('resize', () => { clearTimeout(navRz); navRz = setTimeout(watchNavLine, 100); });
watchNavLine();
$$('[data-run]').forEach((a) => a.addEventListener('click', (ev) => {
  ev.preventDefault();
  const card = $('#run');
  card.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
  setTimeout(() => $('[data-amt]').focus({ preventScroll: true }), reduced ? 0 : 450);
}));

// ---------- hero odometer (dot-matrix digits) ----------
const odoEl = $('[data-odo]');
const odoNum = $('[data-odo-num]');
const heroOdo = odometer(odoNum, { stagger: 70, dur: 1000 });
odoEl.addEventListener('odo:set', (e) => { heroOdo.set(e.detail); });
odoEl.addEventListener('odo:clear', () => { heroOdo.clear(''); odoNum.innerHTML = '<span class="odo-wait">at close</span>'; });

// ---------- the commit card ----------
const card = $('[data-card]');
const amt = $('[data-amt]');
const pxCells = $$('[data-px]').map((el) => ({ el, odo: odometer(el, { stagger: 40, dur: 700 }) }));
const tokOdo = odometer($('[data-tok-odo]'), { stagger: 35, dur: 600 });
let closed = false;

function pricesClose() {
  closed = true;
  const p = priceStr();
  pxCells.forEach(({ el, odo }, i) => setTimeout(() => { el.classList.add('is-set'); odo.set(p); }, i * 90));
}
function pricesReset() {
  closed = false;
  pxCells.forEach(({ el, odo }) => { el.classList.remove('is-set'); odo.clear('at close'); });
}
function renderCard() {
  const r = run();
  $('[data-you-sol]').textContent = fmt.sol(state.mine);
  const lane = LANES[state.lane];
  $('[data-lane-note]').textContent = `${lane.windowMin} min window. Dev vests ${lane.vestDays} days.`;
  tokOdo.set(fmt.tok(r.splitTotal ?? r.myTokens));
  const n = state.wallets;
  $('[data-tok-sub]').textContent = n === 1
    ? 'tokens to you'
    : `tokens to you, ${fmt.tok(r.perWallet.tokens)} in each of ${n} wallets`;
  if (closed) pxCells.forEach(({ odo }) => odo.set(priceStr()));
  renderReceipt();
  if (pressOut && !pressOut.querySelector('b')) pressOut.textContent = pressIdle();
}

$$('[data-lane]').forEach((b) => b.addEventListener('click', () => {
  state.lane = b.dataset.lane;
  $$('[data-lane]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  heroApi && heroApi.setWindow(LANES[state.lane].windowMin);
  renderCard();
  renderVestAxis();
}));
$$('[data-w]').forEach((b) => b.addEventListener('click', () => {
  state.wallets = +b.dataset.w;
  $$('[data-w]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  // before / during / after: the sub line dims while the digits roll, then settles
  const sub = $('[data-tok-sub]');
  sub.classList.add('is-rolling');
  renderCard();
  setTimeout(() => sub.classList.remove('is-rolling'), 650);
}));
amt.addEventListener('input', () => {
  const v = parseFloat(amt.value);
  if (!isFinite(v)) return;
  state.mine = Math.min(25, Math.max(0.1, v));
  renderCard();
  setNote('idle');
});
amt.addEventListener('blur', () => { amt.value = state.mine.toFixed(1); });

// hold-to-commit keycaps: the fill runs left to right inside the key for 620ms, then it commits
const HOLD_MS = 620;
function holdKey(btn, { onHold, onDone, onShort, onIdle }) {
  const label = $('.keycap-label', btn);
  let t = 0, busy = false, shortT = 0;
  const done = () => {
    if (busy) return;
    busy = true;
    clearTimeout(t);
    btn.classList.remove('is-holding');
    btn.classList.add('is-done', 'is-down');
    label.textContent = 'Committed';
    onDone();
    setTimeout(() => { btn.classList.remove('is-done', 'is-down'); label.textContent = 'Commit'; busy = false; }, 1800);
  };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || busy) return;
    btn.setPointerCapture(e.pointerId);
    btn.classList.add('is-down', 'is-holding');
    onHold();
    t = setTimeout(done, HOLD_MS);
  });
  const cancel = () => {
    clearTimeout(t);
    if (busy) return;
    const was = btn.classList.contains('is-holding');
    btn.classList.remove('is-down', 'is-holding');
    if (!was) return onIdle();
    onShort();
    clearTimeout(shortT); shortT = setTimeout(() => { if (!busy) onIdle(); }, 1600);
  };
  btn.addEventListener('pointerup', cancel);
  btn.addEventListener('pointercancel', cancel);
  // a touch long-press opens the context menu at about 500ms, which would cut the 620ms hold short
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  // pointer clicks need the hold; a keyboard click (detail 0) commits straight away
  btn.addEventListener('click', (e) => {
    if (e.detail !== 0) { e.preventDefault(); return; }
    if (btn.type === 'submit') return;
    btn.classList.add('is-down'); setTimeout(done, 120);
  });
  return { press: () => { btn.classList.add('is-down'); setTimeout(done, 120); } };
}

const key = $('[data-commit]');
const note = $('[data-note]');
function setNote(kind) {
  if (kind === 'idle') note.innerHTML = 'Hold to commit. Your block drops into the model opening. Nothing is sent.';
  if (kind === 'hold') note.innerHTML = 'Keep holding…';
  if (kind === 'short') note.innerHTML = 'Hold it a little longer, until the key fills.';
  if (kind === 'done') note.innerHTML = `<b>Your ${fmt.sol(state.mine, 1)} SOL block is in.</b> It lands last. At the close it fills at the same price as all 23 wallets. Nothing was sent.`;
}
const cardKey = holdKey(key, {
  onHold: () => setNote('hold'), onShort: () => setNote('short'), onIdle: () => setNote('idle'),
  onDone: () => { setNote('done'); if (heroApi) heroApi.commit(state.mine); },
});
card.addEventListener('submit', (e) => { e.preventDefault(); cardKey.press(); });
document.addEventListener('keydown', (e) => {
  const inScope = card.contains(document.activeElement) || document.activeElement === document.body;
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && inScope) { e.preventDefault(); cardKey.press(); }
});

// the poster key: the same hold, and it prints the result from the model
const pressOut = $('[data-press-out]');
function pressIdle() { return `Your ${fmt.sol(state.mine, 1)} SOL drops into the model opening and fills at the same price as all 23 wallets. Nothing is sent.`; }
holdKey($('[data-commit-xl]'), {
  onHold: () => { pressOut.textContent = 'Keep holding…'; pressReset(); },
  onShort: () => { pressOut.textContent = 'A little longer, until the key fills.'; },
  onIdle: () => { pressOut.textContent = pressIdle(); },
  onDone: () => {
    const r = run();
    pressOut.innerHTML = `<b>In.</b> ${fmt.sol(state.mine, 1)} SOL buys ${fmt.tok(r.myTokens)} tokens. The dev and 7XK…3F pay the same price. Nothing was sent.`;
    if (heroApi) heroApi.commit(state.mine);
    // payoff: your block drops into the slot, the price rolls, the stamp lands
    const land = () => {
      pressOdo.set(priceStr());
      setTimeout(() => pressStamp.classList.add('in'), reduced ? 0 : 520);
    };
    if (pressApi) pressApi.drop(land); else land();
  },
});
const pressOdo = odometer($('[data-press-odo]'), { stagger: 45, dur: 700 });
const PRESS_GHOST = '0.----';
pressOdo.ghost(PRESS_GHOST, 'Price shows at close');
const pressStamp = $('[data-press-stamp]');
let pressApi = null;
function pressReset() {
  pressStamp.classList.remove('in');
  pressOdo.ghost(PRESS_GHOST, 'Price shows at close');
  if (pressApi) pressApi.reset();
}

// ---------- hero scene (three.js loaded on demand) ----------
let heroApi = null;
const loopBtn = $('[data-loop]');
async function bootHero() {
  const canvas = $('[data-gl]');
  try {
    const gl = canvas.getContext('webgl2');
    if (!gl) throw new Error('no webgl2');
    const { startHero } = await import('./hero.js');
    heroApi = await startHero({
      canvas, stage: $('[data-scene]'), overlay: $('[data-ov]'),
      onClose: pricesClose, onReset: pricesReset, getPrice: priceStr, reduced,
    });
    window.__evenHero = heroApi;   // read-only handle for screenshots and QA
    document.documentElement.classList.add('gl-on');
    if (reduced) { loopBtn.setAttribute('aria-pressed', 'true'); $('[data-loop-label]').textContent = 'Play'; }
  } catch (err) {
    document.documentElement.classList.add('no-gl');
    loopBtn.hidden = true;
    pricesClose();
    heroOdo.set(priceStr());
    odoEl.classList.add('is-set');
  }
}
loopBtn.addEventListener('click', () => {
  if (!heroApi) return;
  const paused = heroApi.playing;
  if (paused) heroApi.pause(); else heroApi.play();
  loopBtn.setAttribute('aria-pressed', String(paused));
  $('[data-loop-label]').textContent = paused ? 'Play' : 'Pause';
});

// ---------- compare wipe ----------
const cmp = $('[data-cmp]');
const cmpRange = $('[data-cmp-range]');
cmpRange.addEventListener('input', () => { cmpWiped = true; cmp.style.setProperty('--pos', cmpRange.value + '%'); });
// on scroll-in the wipe sweeps across once, from all "other launches" to the rest point at 50%,
// with the line just left of ONE PRICE, so no letter is ever cut at rest
let cmpWiped = reduced;
if (!reduced) {
  cmp.style.setProperty('--pos', '100%');
  new IntersectionObserver(([e], ob) => {
    if (!e.isIntersecting) return;
    ob.disconnect();
    if (cmpWiped) return;
    const t0 = performance.now(), D = 1100;
    const step = (now) => {
      if (cmpWiped) return;
      const k = Math.min(1, (now - t0) / D);
      const v = 100 - 52 * (1 - Math.pow(1 - k, 3));
      cmp.style.setProperty('--pos', v.toFixed(2) + '%');
      if (k < 1) requestAnimationFrame(step); else { cmpWiped = true; cmpRange.value = 48; }
    };
    setTimeout(() => requestAnimationFrame(step), 200);
  }, { threshold: 0.55 }).observe(cmp);
}

// ---------- kinetic beat: one scene. The phrase builds word by word, then collapses into SAME ----------
const beat = $('[data-beat]');
const bWords = $$('.beat-words .w', beat);
const bBuild = $('[data-words]');
const stack = $('[data-stack]');
const clamp01 = (v) => Math.min(1, Math.max(0, v));
function beatScroll() {
  if (reduced) return;
  const r = beat.getBoundingClientRect();
  const span = r.height - innerHeight;
  const p = clamp01(-r.top / span);
  // build: six words land one after another and stay (fomo builds the phrase, it never replaces it)
  const vis = [1, 0, 0];
  bWords.forEach((w, i) => {
    // "Same window." is already on screen as the section scrolls in: no empty field before the scene starts
    const a = i < 2 ? -1 : 0.04 + (i - 2) * 0.09;
    const k = clamp01((p - a) / 0.05);
    const e = 1 - Math.pow(1 - k, 3);
    // collapse: the words after "Same" leave, the three "Same"s hold
    const out = w.classList.contains('s') ? 0 : clamp01((p - 0.5) / 0.1);
    w.style.opacity = (e * (1 - out)).toFixed(3);
    if (i === 2) vis[1] = e; if (i === 4) vis[2] = e;
    w.style.transform = `translate(${(out * 0.3).toFixed(3)}em, ${((1 - e) * 0.18).toFixed(3)}em)`;
  });
  // optical centre: the phrase block sits on the lines that are showing, not on all three
  bBuild.style.transform = `translateY(${((2 - vis[1] - vis[2]) / 2).toFixed(3)}em)`;
  // hand-off: the held "Same"s give way to the stamped stack
  const s = clamp01((p - 0.6) / 0.16);
  bBuild.style.opacity = (1 - clamp01((p - 0.6) / 0.08)).toFixed(3);
  stack.style.setProperty('--s', s.toFixed(3));
}
// the scrub only runs while the beat is on screen: an observer starts and stops one rAF loop,
// and the loop does work only on frames where the page actually moved
let beatRaf = 0, beatOn = false, beatY = NaN;
function beatLoop() {
  beatRaf = 0;
  if (!beatOn) return;
  if (scrollY !== beatY) { beatY = scrollY; beatScroll(); }
  beatRaf = requestAnimationFrame(beatLoop);
}
new IntersectionObserver(([e]) => {
  beatOn = e.isIntersecting;
  beatY = NaN;
  if (beatOn && !beatRaf) beatRaf = requestAnimationFrame(beatLoop);
  if (!beatOn) beatScroll();   // settle the end state when it leaves fast
}, { rootMargin: '50% 0px' }).observe(beat);   // starts half a screen early, so a jump back in never paints a stale frame
beatScroll();

// ---------- how: auto-playing step story ----------
const STEP_MS = 5200;
const tabs = $$('[data-step]');
const panels = tabs.map((t) => $('#' + t.getAttribute('aria-controls')));
const titles = ['Commits by minute', 'The close', 'One aggregate buy', 'Pro-rata split', 'Dev vest'];
const story = $('[data-story]');
const pauseBtn = $('[data-story-pause]');
let step = 0, stepT0 = performance.now(), storyPaused = reduced, hoverHold = false, storyVisible = false, storyRaf = 0, elapsed = 0;
if (reduced) pauseBtn.setAttribute('aria-pressed', 'true');

function show(i, focus = false) {
  step = (i + tabs.length) % tabs.length;
  tabs.forEach((t, k) => {
    const on = k === step;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    panels[k].hidden = !on;
    t.querySelector('.prog').style.setProperty('--p', 0);
  });
  $('[data-stage-title]').textContent = titles[step];
  if (focus) tabs[step].focus();
  elapsed = 0; stepT0 = performance.now();
  runPanel(step);
}
// the window holds the tallest panel's height, so auto-advance never makes it jump
const stageWin = $('.stage-win');
function sizeWin() {
  stageWin.style.minHeight = '';
  // measure the vest readout at its longest, so its count-up can't grow the window
  const vp = $('[data-vest-pct]'), vpText = vp.textContent;
  vp.textContent = `100% at day ${LANES[state.lane].vestDays}`;
  let tall = 0;
  panels.forEach((p, k) => {
    panels.forEach((q, j) => { q.hidden = j !== k; });
    tall = Math.max(tall, stageWin.offsetHeight);
  });
  panels.forEach((q, j) => { q.hidden = j !== step; });
  vp.textContent = vpText;
  stageWin.style.minHeight = tall + 'px';
}
let winT = 0;
addEventListener('resize', () => { clearTimeout(winT); winT = setTimeout(sizeWin, 120); });
sizeWin();
if (document.fonts) document.fonts.ready.then(sizeWin);
tabs.forEach((t, k) => {
  t.addEventListener('click', () => show(k));
  t.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); show(step + 1, true); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); show(step - 1, true); }
  });
});
$('[data-prev]').addEventListener('click', () => show(step - 1));
$('[data-next]').addEventListener('click', () => show(step + 1));
pauseBtn.addEventListener('click', () => {
  storyPaused = !storyPaused;
  pauseBtn.setAttribute('aria-pressed', String(storyPaused));
  pauseBtn.setAttribute('aria-label', storyPaused ? 'Play the steps' : 'Pause the steps');
  stepT0 = performance.now() - elapsed;
  kickStory();
  if (storyPaused) walkStop(); else walkRun();
});
story.addEventListener('pointerenter', () => { hoverHold = true; });
story.addEventListener('pointerleave', () => { hoverHold = false; stepT0 = performance.now() - elapsed; kickStory(); });
story.addEventListener('focusin', () => { hoverHold = true; });
story.addEventListener('focusout', () => { hoverHold = false; stepT0 = performance.now() - elapsed; kickStory(); });
function storyTick(now) {
  storyRaf = 0;
  if (storyPaused || hoverHold || !storyVisible) return;
  elapsed = now - stepT0;
  const p = Math.min(1, elapsed / STEP_MS);
  tabs[step].querySelector('.prog').style.setProperty('--p', p.toFixed(3));
  if (p >= 1) show(step + 1);
  storyRaf = requestAnimationFrame(storyTick);
}
function kickStory() { if (!storyRaf && !storyPaused && !hoverHold && storyVisible) storyRaf = requestAnimationFrame(storyTick); }
new IntersectionObserver(([e]) => {
  const was = storyVisible;
  storyVisible = e.isIntersecting;
  if (storyVisible && !was) { stepT0 = performance.now() - elapsed; runPanel(step); kickStory(); }
  if (!storyVisible) walkStop();
}, { threshold: 0.35 }).observe(story);

// mini UIs
const panelTimers = [];
function clearPanel() { panelTimers.splice(0).forEach(clearTimeout); }
const later = (fn, ms) => panelTimers.push(setTimeout(fn, reduced ? 0 : ms));

// 1. commits-by-minute heatmap with a walking tooltip
const heat = $('[data-heat]');
const tip = $('[data-heat-tip]');
const HEAT = (() => {
  // the loop's 23 commits placed on minutes 1 to 15 (model, deterministic)
  const sols = [2.0, 0.5, 1.2, 0.8, 3.0, 0.4, 1.5, 0.6, 0.9, 2.5, 0.3, 1.8, 0.7, 4.0, 1.1, 0.5, 7.0, 2.4, 1.0, 3.2, 1, 1.6, 2.0];
  const mins = [1, 2, 2, 3, 3, 4, 5, 5, 6, 7, 7, 7, 8, 9, 9, 10, 11, 12, 12, 13, 13, 14, 15];
  const bucket = (s) => (s < 0.6 ? 0 : s < 1.1 ? 1 : s < 2.1 ? 2 : s < 4.1 ? 3 : 4);
  const cells = Array.from({ length: 5 }, () => Array.from({ length: 15 }, () => ({ n: 0, sol: 0 })));
  sols.forEach((s, i) => { const c = cells[4 - bucket(s)][mins[i] - 1]; c.n++; c.sol += s; });
  return cells;
})();
const BUCKET = ['4+ SOL', '2 to 4 SOL', '1 to 2 SOL', '0.6 to 1 SOL', 'under 0.6 SOL'];
HEAT.forEach((row, r) => row.forEach((c, m) => {
  const i = document.createElement('i');
  i.dataset.l = c.n ? Math.min(4, 1 + Math.round(c.sol)) : 0;
  if (c.n) i.dataset.l = c.sol >= 4 ? 4 : c.sol >= 2 ? 3 : c.sol >= 1 ? 2 : 1;
  i.dataset.r = r; i.dataset.m = m;
  heat.appendChild(i);
}));
const tipCells = $$('i', heat).filter((i) => HEAT[i.dataset.r][i.dataset.m].n);
// per-minute totals (the column sums of the same 23 model commits) and the running total
const MIN_SOL = HEAT[0].map((_, m) => HEAT.reduce((a, row) => a + row[m].sol, 0));
const MIN_N = HEAT[0].map((_, m) => HEAT.reduce((a, row) => a + row[m].n, 0));
const RUN_SOL = MIN_SOL.reduce((a, v, m) => (a.push((m ? a[m - 1] : 0) + v), a), []);
const bars = $('[data-bars]');
const barMax = Math.max(...MIN_SOL);
bars.innerHTML = MIN_SOL.map((v) => `<i style="--h:${(v / barMax).toFixed(3)}"></i>`).join('');
const heatGrid = $('[data-heat-grid]');
const band = $('[data-band]');
const pill = $('[data-pill]');
const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
function moveTip(cell) {
  $$('.is-tip', heat).forEach((x) => x.classList.remove('is-tip'));
  cell.classList.add('is-tip');
  const m = +cell.dataset.m;
  const c = HEAT[cell.dataset.r][m];
  const row = BUCKET[cell.dataset.r];
  // the tip reads as a sentence: what landed here, then where the opening stood by this minute
  const n = MIN_N[m];
  $('b', tip).textContent = c.n ? `${fmt.sol(c.sol, 1)} SOL at minute ${m + 1}` : `No ${row} commits at minute ${m + 1}`;
  $('span', tip).textContent = (c.n ? `${words[c.n] || c.n} commit${c.n > 1 ? 's' : ''} of ${row}. ` : n ? `${words[n] || n} other commit${n > 1 ? 's' : ''} that minute. ` : '')
    + `${fmt.sol(RUN_SOL[m], 1)} SOL in so far.`;
  // the hovered minute: a faint band through the bars and the grid, its bar lit, a pill on the axis
  const gr = heatGrid.getBoundingClientRect(), cr = cell.getBoundingClientRect(), br = bars.getBoundingClientRect(), hr = heat.getBoundingClientRect();
  heatGrid.style.setProperty('--bx', (cr.left - gr.left) + 'px');
  heatGrid.style.setProperty('--bw', cr.width + 'px');
  heatGrid.style.setProperty('--by', (br.top - gr.top) + 'px');
  heatGrid.style.setProperty('--bh', (hr.bottom - br.top) + 'px');
  heatGrid.classList.add('has-band');
  $$('i', bars).forEach((b, k) => b.classList.toggle('is-on', k === m));
  pill.textContent = `min ${m + 1}`;
  const pw = pill.offsetWidth, hx = hr.left - gr.left;
  const pxc = Math.max(hx, Math.min(gr.width - pw, cr.left - gr.left + cr.width / 2 - pw / 2));
  heatGrid.style.setProperty('--pxc', pxc + 'px');
  // the pill replaces any axis label it would sit on, so no half-covered "mi" peeks out
  $$('.heat-axis > span', heatGrid).forEach((s) => {
    const sr = s.getBoundingClientRect(), l = sr.left - gr.left;
    s.classList.toggle('is-hid', l < pxc + pw + 4 && l + sr.width > pxc - 4);
  });
  const pr = panels[0].getBoundingClientRect();
  // the tip stays inside the cell grid: it never covers the size labels on the left, and on a phone
  // its second line wraps to the grid's width instead of running across the labels
  tip.style.maxWidth = hr.width + 'px';
  const tw = tip.offsetWidth;
  const lo = hr.left - pr.left, hi = hr.right - pr.left - tw;
  const x = Math.max(lo, Math.min(hi, cr.left - pr.left + cr.width / 2 - tw / 2));
  tip.style.setProperty('--tx', x + 'px');
  // always above the cell: that lands on the minute bars (whose band still shows), never on the totals,
  // the size labels or the minute pill under the grid
  tip.style.setProperty('--ty', (cr.top - pr.top - tip.offsetHeight - 10) + 'px');
}
// the walker steps the tip through the commits; a pointer or keyboard on the grid takes it over,
// Pause stops it, and it only resumes when the pointer has left and the steps are playing
let heatHold = false, walkI = 0, walkT = 0;
function walkStop() { clearTimeout(walkT); walkT = 0; }
function walkRun() {
  walkStop();
  if (step !== 0 || storyPaused || heatHold || !storyVisible || reduced) return;
  const tick = () => { moveTip(tipCells[walkI % tipCells.length]); walkI++; walkT = setTimeout(tick, 380); };
  walkT = setTimeout(tick, 380);
}
$$('i', heat).forEach((cell) => {
  cell.tabIndex = -1;
  const c = HEAT[cell.dataset.r][cell.dataset.m];
  cell.setAttribute('role', 'img');
  cell.setAttribute('aria-label', c.n ? `Minute ${+cell.dataset.m + 1}: ${c.n} commit${c.n > 1 ? 's' : ''}, ${fmt.sol(c.sol, 1)} SOL` : `Minute ${+cell.dataset.m + 1}: no commits`);
});
tipCells.forEach((c) => { c.tabIndex = 0; });
heat.addEventListener('pointerover', (e) => {
  const cell = e.target.closest('i'); if (!cell) return;
  heatHold = true; walkStop(); moveTip(cell);
});
heat.addEventListener('pointerleave', () => { heatHold = false; walkRun(); });
heat.addEventListener('focusin', (e) => { const cell = e.target.closest('i'); if (!cell) return; heatHold = true; walkStop(); moveTip(cell); });
heat.addEventListener('focusout', () => { heatHold = false; walkRun(); });

// 2. close
function runClose() {
  const clock = $('[data-close-clock]'), st = $('[data-close-state]'), stamp = $('[data-close-stamp]');
  stamp.classList.remove('in'); st.classList.remove('is-closed');
  let s = 3;
  clock.textContent = '00:03'; st.textContent = 'Open, closing';
  // the last commits land with the clock, one more arrives at 00:00 and is refused
  // a live log: each row prints behind a block cursor as it lands; the rows above it step back
  const feed = $$('li', $('[data-feed]'));
  feed.forEach((li) => {
    li.classList.remove('in', 'is-new'); li.removeAttribute('data-age');
    // an interrupted run leaves half-typed cells: put the full text back so each skeleton bar keeps its length
    if (li.dataset.full) JSON.parse(li.dataset.full).forEach((t, k) => { li.children[k].textContent = t; });
  });
  feed.forEach((li, i) => later(() => typeRow(li, feed.slice(0, i)), i < 3 ? 150 + i * 800 : 2500));
  const tick = () => {
    s--;
    clock.textContent = `00:0${Math.max(0, s)}`;
    if (s <= 0) { st.textContent = 'Closed. No more commits.'; st.classList.add('is-closed'); later(() => stamp.classList.add('in'), 450); return; }
    later(tick, 800);
  };
  later(tick, 800);
}
const cursor = () => Object.assign(document.createElement('i'), { className: 'cur' });
function typeRow(li, above) {
  above.forEach((x, k) => { x.classList.remove('is-new'); x.dataset.age = String(Math.min(2, above.length - k)); $$('.cur', x).forEach((c) => c.remove()); });
  const cells = [...li.children];
  if (!li.dataset.full) li.dataset.full = JSON.stringify(cells.map((c) => c.textContent));
  const full = JSON.parse(li.dataset.full);
  li.classList.add('in', 'is-new');
  if (reduced) { cells.forEach((c, k) => { c.textContent = full[k]; }); return; }
  cells.forEach((c) => { c.textContent = ''; });
  // the time prints at once (it is the clock), the wallet and the amount type out
  cells[0].textContent = full[0];
  const cur = cursor();
  let k = 1, j = 0;
  const step = () => {
    if (!li.classList.contains('in')) return;
    if (k >= cells.length) { cells[cells.length - 1].appendChild(cur); return; }
    j++;
    cells[k].textContent = full[k].slice(0, j);
    cells[k].appendChild(cur);
    if (j >= full[k].length) { k++; j = 0; }
    later(step, 24);
  };
  step();
}
// 3. one buy (the same model row the hero drops: 7XK first and tallest, you near the end)
const MERGE_SOL = [7, 0.5, 2.5, 0.3, 1.2, 4, 0.8, 0.4, 2, 1, 1.8, 0.6, 3, 0.9, 0.5, 2.4, 0.7, 1.5, 1, 1.1, 3.2, 1.6, 2];
$('[data-merge-row]').innerHTML = MERGE_SOL.map((v) => `<i style="--h:${(0.18 + 0.82 * Math.pow(v / 7, 0.85)).toFixed(3)}"></i>`).join('');
function runBuy() {
  const r = settle({ total: OTHERS + state.mine, mine: state.mine, minRaise: MIN_RAISE });
  $('[data-tx-sol]').textContent = fmt.sol(r.used);
  $('[data-tx-tok]').textContent = fmt.tok(r.tokens);
  $('[data-tx-px]').textContent = `${fmt.perM(r.price)} per 1M`;
  // 23 commits, each its own height, close up into one bar: one buy
  const mg = $('[data-merge]');
  mg.classList.remove('is-one');
  later(() => mg.classList.add('is-one'), 350);
  const rows = $$('.tx-row', panels[2]);
  rows.forEach((x) => x.classList.remove('in'));
  rows.forEach((x, i) => later(() => x.classList.add('in'), 700 + i * 180));
}
// 4. funnel: an oversubscribed model opening
function runFunnel() {
  const r = settle({ total: 120, mine: 1, minRaise: MIN_RAISE });
  const f = $('[data-funnel]');
  const cols = [
    { v: r.total, label: 'Committed', pct: 1 },
    { v: r.used, label: 'Filled at one price', pct: r.used / r.total },
    { v: r.overflow, label: 'Refunded pro-rata', pct: r.overflow / r.total },
  ];
  f.innerHTML = cols.map((c) => `<div class="fcol"><span class="fv">${fmt.sol(c.v)} SOL</span><span class="fp">${fmt.pct(c.pct)}</span><span class="ftrack"></span><span class="fbar" style="height:${Math.max(4, c.pct * 100)}%"></span><span class="fl">${c.label}</span></div>`).join('');
  $$('.fbar', f).forEach((b, i) => later(() => b.classList.add('in'), 150 + i * 220));
}
// 5. vest meter
let vestRaf = 0;
function renderVestAxis() { $('[data-vest-end]').textContent = `Day ${LANES[state.lane].vestDays}`; }
function runVest() {
  cancelAnimationFrame(vestRaf);
  const days = LANES[state.lane].vestDays;
  const fill = $('[data-meter-fill]'), pct = $('[data-vest-pct]');
  const t0 = performance.now(), D = reduced ? 1 : 3600;
  const f = (now) => {
    const p = Math.min(1, (now - t0) / D);
    fill.style.setProperty('--v', p);
    pct.textContent = `${Math.round(p * 100)}% at day ${Math.round(p * days)}`;
    if (p < 1) vestRaf = requestAnimationFrame(f);
  };
  vestRaf = requestAnimationFrame(f);
}
function runPanel(i) {
  clearPanel();
  walkStop();
  if (i === 0) { walkI = 1; moveTip(tipCells[0]); walkRun(); }
  if (i === 1) runClose();
  if (i === 2) runBuy();
  if (i === 3) runFunnel();
  if (i === 4) runVest();
}
renderVestAxis();

// ---------- bundling slider ----------
const bw = $('[data-bw]');
const B_SOL = 5;
const b1 = odometer($('[data-b1]'), { stagger: 30, dur: 500 });
const bn = odometer($('[data-bn]'), { stagger: 30, dur: 500 });
function renderBundle() {
  const n = +bw.value;
  const one = settle({ total: 40, mine: B_SOL, wallets: 1, minRaise: MIN_RAISE });
  const many = settle({ total: 40, mine: B_SOL, wallets: n, minRaise: MIN_RAISE });
  $('[data-bw-label]').textContent = n === 1 ? '1 wallet' : `${n} wallets`;
  $('[data-bn-label]').textContent = n === 1 ? 'Spread over 1 wallet, total' : `Spread over ${n} wallets, total`;
  $('[data-beach]').textContent = n === 1 ? 'One wallet holds all of it.' : `Each of the ${n} wallets holds ${fmt.tok(many.splitTotal / n)}.`;
  $('[data-bundle-n]').textContent = n;
  $('[data-bundle-n]').nextSibling.textContent = n === 1 ? ' wallet, 5.00 SOL' : ' wallets, same 5.00 SOL';
  if (bundleApi && n !== bundleN) { bundleN = n; bundleApi.set(n); }
  b1.set(fmt.tok(one.myTokens));
  bn.set(fmt.tok(many.splitTotal));
  const edge = Math.round(many.splitTotal - one.myTokens);
  $('[data-bedge]').textContent = `${Math.abs(edge) < 1 ? 0 : fmt.int(edge)} tokens`;
}
$('[data-bsol]').textContent = `${fmt.sol(B_SOL)} SOL`;
bw.addEventListener('input', renderBundle);
let bundleApi = null, bundleN = 0;

// ---------- the end "=": two bars snap together on scroll-in ----------
const eq = $('[data-eq]');
new IntersectionObserver(([e], ob) => { if (e.isIntersecting) { eq.classList.add('in'); ob.disconnect(); } }, { threshold: 0.5 }).observe(eq);

// ---------- the other three.js scenes: loaded when they come near ----------
function nearby(el, fn) {
  new IntersectionObserver(([e], ob) => { if (e.isIntersecting) { ob.disconnect(); fn(); } }, { rootMargin: '400px 0px' }).observe(el);
}
nearby($('[data-press-stage]'), async () => {
  try {
    const { startPress } = await import('./press.js');
    pressApi = await startPress({ canvas: $('[data-press-gl]'), stage: $('[data-press-stage]'), reduced });
    $('[data-press-stage]').classList.add('gl-on');
  } catch (err) { /* the still stays */ }
});
nearby($('[data-bundle-art]'), async () => {
  try {
    const { startBundle } = await import('./bundle.js');
    bundleApi = await startBundle({ canvas: $('[data-bundle-gl]'), stage: $('[data-bundle-art]'), reduced });
    bundleN = +bw.value; bundleApi.set(bundleN);
    $('[data-bundle-art]').classList.add('gl-on');
  } catch (err) { /* the baked plate stays */ }
});

// ---------- receipt ----------
const rcBody = $('[data-rc-body]');
const termLines = $('[data-term-lines]');
function renderReceipt() {
  const r = run();
  const lane = LANES[state.lane];
  const win = `+${String(lane.windowMin).padStart(2, '0')}:00`;
  const rows = [
    ['+02:14', 'commit', fmt.sol(state.mine)],
    [win, 'close', fmt.sol(r.total)],
    [win, 'buy', fmt.sol(r.used)],
    [win, 'split', fmt.sol(r.myRefund)],
    [`day ${lane.vestDays}`, 'vest', '1.00'],
  ];
  rcBody.innerHTML = rows.map(([time, ins, sol]) =>
    `<tr><td class="num">${time}</td><td><span class="ins ${ins === 'buy' ? 'ins-buy' : ''}">${ins}</span></td><td class="r num">${sol}</td></tr>`).join('');
  $('[data-rc-price]').textContent = fmt.perM(r.price);
  const lines = [
    ['ok', 'one buy, 0 in front'],
    ['ok', `you get ${fmt.tok(r.myTokens)} tokens`],
    ['ok', `dev vests ${lane.vestDays} days`],
  ];
  const wasIn = termLines.dataset.shown === '1';
  termLines.innerHTML = lines.map(([k, t]) => `<li class="${wasIn ? 'in' : ''}"><span class="${k}" aria-hidden="true"></span><span>${t}</span></li>`).join('');
}
new IntersectionObserver(([e]) => {
  if (!e.isIntersecting || termLines.dataset.shown === '1') return;
  termLines.dataset.shown = '1';
  $$('li', termLines).forEach((li, i) => setTimeout(() => li.classList.add('in'), reduced ? 0 : 200 + i * 260));
}, { threshold: 0.4 }).observe($('[data-term]'));

// ---------- copy pill ----------
const copyBtn = $('[data-copy]');
copyBtn.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText('evenit.fun/open/$TICKER'); } catch (e) { /* clipboard blocked: the check still shows what was meant */ }
  copyBtn.classList.add('is-done');
  copyBtn.setAttribute('aria-label', 'Copied');
  setTimeout(() => { copyBtn.classList.remove('is-done'); copyBtn.setAttribute('aria-label', 'Copy the link format'); }, 1600);
});

// ---------- boot ----------
renderCard();
renderBundle();
show(0);
if ('requestIdleCallback' in window) requestIdleCallback(bootHero, { timeout: 400 }); else setTimeout(bootHero, 60);

// launch panel: $EVEN contract + X link from launch.json
initLaunch();
