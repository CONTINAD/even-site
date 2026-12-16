import { settle, modelCommits, capSol, LANES, fmt } from './model.js';

document.documentElement.classList.add('js');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- headline word index ---------- */
$$('.hero__title .w').forEach((w, i) => w.style.setProperty('--i', i));

/* ---------- odometer ---------- */
function odo(el, str) {
  if (!el) return;
  const chars = [...str];
  const sig = chars.map((c) => (/\d/.test(c) ? 'd' : c)).join('');
  if (el.dataset.sig !== sig) {
    el.dataset.sig = sig;
    el.innerHTML = '<span class="vh"></span>';
    el.classList.add('odo-wrap');
    for (const c of chars) {
      if (/\d/.test(c)) {
        const col = document.createElement('span'); col.className = 'odo'; col.setAttribute('aria-hidden', 'true');
        const d = document.createElement('span'); d.className = 'odo__d'; d.style.setProperty('--d', 0);
        d.innerHTML = '0123456789'.split('').map((n) => `<span>${n}</span>`).join('');
        col.append(d); el.append(col);
      } else {
        const s = document.createElement('span'); s.className = 'odo__s'; s.setAttribute('aria-hidden', 'true'); s.textContent = c; el.append(s);
      }
    }
    el.firstChild.textContent = str;
    requestAnimationFrame(() => requestAnimationFrame(() => odo(el, str)));
    return;
  }
  el.firstChild.textContent = str;
  const ds = $$('.odo__d', el);
  let i = 0;
  for (const c of chars) if (/\d/.test(c)) ds[i++].style.setProperty('--d', c);
}

/* ---------- hero model + drill ---------- */
const S = { lane: 'openings', total: 40, mine: 1, wallets: 1, minRaise: 10, dev: 1 };
const el = {
  model: $('#model'), rows: $('#rows'), clock: $('#clock'), phase: $('#phase'),
  potNow: $('#potNow'), potGoal: $('#potGoal'), potFill: $('#potFill'), minMark: $('#minMark'), capMark: $('#capMark'),
  toggle: $('#drillToggle'), bubble: $('#bubble'), level: $('.art--level'), lvl: $('.art--level .lvl'),
  totalIn: $('#total'), mineIn: $('#mine'), totalOut: $('#totalOut'), mineOut: $('#mineOut'), minOut: $('#minOut'),
  rPrice: $('#rPrice'), rMine: $('#rMine'), rMineNote: $('#rMineNote'), rCap: $('#rCap'), rRefund: $('#rRefund'),
};

let R = null;          // settle result
let commits = [];      // model rows
function compute() {
  const total = Math.max(S.total, S.mine + S.dev);
  R = settle({ total, mine: S.mine, wallets: S.wallets, minRaise: S.minRaise });
  commits = modelCommits(total, S.mine, S.dev).map((c, i) => ({ ...c, at: [0.16, 0.05, 0.34, 0.24][i] ?? 0.6 }));
}

function renderRows() {
  el.rows.innerHTML = commits.map((c, i) => `
    <div class="row ${c.you ? 'row--you' : ''} ${c.dev ? 'row--dev' : ''}" role="row" data-i="${i}">
      <span class="row__who" role="cell"><i class="row__dot"></i>${c.who}${c.you && S.wallets > 1 ? ` <span class="row__sub"><span class="long">${S.wallets} wallets</span><span class="short">×${S.wallets}</span></span>` : ''}${c.dev ? ` <span class="row__sub">vests ${LANES[S.lane].vestDays}d</span>` : ''}</span>
      <span class="row__sol" role="cell"></span>
      <span class="row__price" role="cell"></span>
      <span class="row__tok" role="cell"></span>
    </div>`).join('');
}

function setControlsUI() {
  el.totalOut.textContent = `${S.total} SOL`;
  el.mineOut.textContent = `${fmt.sol(S.mine)} SOL`;
  el.minOut.textContent = `${S.minRaise} SOL`;
  for (const inp of [el.totalIn, el.mineIn]) {
    const p = (inp.value - inp.min) / (inp.max - inp.min);
    inp.style.setProperty('--fill', p * 100 + '%');
  }
  const short = S.minRaise > R.total;
  const scale = short ? S.minRaise : R.total * 1.02;
  el.potGoal.textContent = fmt.sol(short ? S.minRaise : R.total);
  $('#potUnit').textContent = short ? 'SOL min' : 'SOL';
  el.minMark.style.setProperty('--at', Math.min(S.minRaise / scale, 1));
  el.minMark.classList.toggle('is-end', S.minRaise / scale > 0.94);
  $('#speed').textContent = `${LANES[S.lane].windowMin} min shown in 10 s`;
  const cap = capSol();
  el.capMark.hidden = cap >= scale;
  el.capMark.style.setProperty('--at', cap / scale);
  el.potFill.dataset.scale = scale;
}

function setPot(sol) {
  el.potNow.textContent = fmt.sol(sol);
  el.potFill.style.setProperty('--p', sol / +el.potFill.dataset.scale);
}

function setClock(sec) {
  sec = Math.max(0, Math.ceil(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  el.clock.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function showRowsProgress(p) {
  $$('.row', el.rows).forEach((row, i) => {
    const c = commits[i];
    const sol = $('.row__sol', row);
    if (p >= c.at) {
      const k = Math.min(1, (p - c.at) / 0.12);
      sol.textContent = fmt.sol(c.sol * (c.rest ? Math.min(1, (p - c.at) / (1 - c.at)) : k));
      if (!row.dataset.in) { row.dataset.in = 1; row.classList.add('is-in'); }
    } else {
      sol.textContent = '';
      delete row.dataset.in; row.classList.remove('is-in');
    }
    $('.row__price', row).textContent = '';
    $('.row__tok', row).textContent = '';
  });
}

function placeLevel() {
  const rows = $$('.row__price', el.rows); if (!rows.length) return;
  const box = $('.rows', el.model).getBoundingClientRect();
  const a = rows[0].getBoundingClientRect();
  const line = $('#levelline');
  const ra = rows[0].closest('.row').getBoundingClientRect(), rb = rows[rows.length - 1].closest('.row').getBoundingClientRect();
  line.style.setProperty('--lt', ra.top - box.top + 2 + 'px');
  line.style.setProperty('--lh', rb.bottom - ra.top - 2 + 'px');
  line.style.setProperty('--ll', a.left - box.left - 6 + 'px');
  line.style.setProperty('--lw', a.width + 12 + 'px');
  // caption spans the empty price and token columns while the window is open
  const tk = $$('.row__tok', el.rows)[0].getBoundingClientRect();
  const cap = $('#acP');
  const mid = rows[Math.floor((rows.length - 1) / 2)].closest('.row').getBoundingClientRect();
  cap.style.setProperty('--ax', (a.left + tk.right) / 2 - box.left + 'px');
  cap.style.setProperty('--ay', (mid.top + mid.bottom) / 2 - box.top + 'px');
}
addEventListener('resize', placeLevel);
function showSettledRows() {
  placeLevel();
  $$('.row', el.rows).forEach((row, i) => {
    const c = commits[i];
    $('.row__sol', row).textContent = fmt.sol(c.sol);
    const price = $('.row__price', row), tok = $('.row__tok', row);
    if (!R.met) { price.textContent = 'refunded'; tok.textContent = '0'; return; }
    odo(price, fmt.perM(R.price));
    tok.textContent = fmt.tok((c.sol / R.total) * R.tokens);
  });
}

function showReadout(settled) {
  el.model.classList.toggle('is-refund', !R.met);
  const cells = [el.rPrice, el.rMine, el.rCap, el.rRefund];
  if (!R.met) {
    cells.forEach((c) => { c.dataset.sig = ''; c.classList.remove('odo-wrap'); });
    el.rPrice.textContent = 'None';
    el.rMine.textContent = '0'; el.rMineNote.textContent = 'not met';
    el.rCap.textContent = '0%'; el.rRefund.textContent = fmt.sol(R.myRefund);
    return;
  }
  if (settled) {
    odo(el.rPrice, fmt.perM(R.price));
    odo(el.rMine, fmt.tok(R.myTokens));
    el.rMineNote.textContent = S.wallets > 1 ? `${S.wallets} × ${fmt.tok(R.perWallet.tokens)}` : 'tokens';
    odo(el.rCap, fmt.pct(R.capUsed));
    odo(el.rRefund, fmt.sol(R.myRefund));
  } else {
    cells.forEach((c) => { c.dataset.sig = ''; c.classList.remove('odo-wrap'); c.innerHTML = '<i class="skel" aria-label="Set at close"></i>'; });
    el.rMineNote.textContent = 'tokens';
  }
}

/* bubble: follows a spring while commits arrive (wide swings between the outer rings),
   then snaps to centre at the close with an ease-out and a ~1.5px overshoot. */
const B = { x: 0, v: 0, target: 0, k: 26, c: 4.2, snap: null };
// liquid feel: the bubble squashes a little as it runs toward either end of the vial
function squash(x) { const k = Math.min(1, Math.max(0, (Math.abs(x) - 36) / 50)); return (1 - 0.08 * k * k * (3 - 2 * k)).toFixed(3); }
function setBubble(x) { el.bubble.style.setProperty('--b', x.toFixed(2)); el.bubble.style.setProperty('--sq', squash(x)); }
// cubic-bezier(.22, 1, .36, 1), the site ease
function ease(x) {
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 18; i++) { t = (lo + hi) / 2; const bx = 3 * .22 * t * (1 - t) ** 2 + 3 * .36 * t * t * (1 - t) + t ** 3; if (bx < x) lo = t; else hi = t; }
  return 3 * t * (1 - t) ** 2 + 3 * t * t * (1 - t) + t ** 3;
}
function snapFrom(x0, stamp) {
  const px = 1 / Math.max(1, 0.0011492 * el.bubble.closest('.lvl').getBoundingClientRect().width); // 1px in bubble units
  const dir = -Math.sign(x0 || -1);
  B.snap = { x0, t: performance.now(), dur: 700, stamp, a: dir * 6 * px, b: -dir * 2 * px };
}
function snapAt(now) {
  const q = Math.min(1, (now - B.snap.t) / B.snap.dur);
  const { x0, a, b } = B.snap;
  let x;
  if (q < 0.55) x = x0 + (a - x0) * ease(q / 0.55);
  else if (q < 0.8) x = a + (b - a) * ease((q - 0.55) / 0.25);
  else x = b + (0 - b) * ease((q - 0.8) / 0.2);
  if (q >= 1) {
    if (B.snap.stamp) el.model.classList.add('is-stamped');
    B.snap = null; B.x = 0; B.v = 0; return 0;
  }
  return x;
}
function refundX() { return (B.x >= 0 ? 1 : -1) * Math.max(Math.abs(B.x), 64); }
const PH = { window: 10000, close: 1300, settle: 1700, hold: 4000 };
const LOOP = PH.window + PH.close + PH.settle + PH.hold;
let t0 = performance.now(), paused = false, offscreen = false, pausedAt = 0, phaseNow = '', raf = 0, lastT = performance.now();

function phaseAt(t) {
  if (t < PH.window) return ['window', t / PH.window];
  t -= PH.window; if (t < PH.close) return ['close', t / PH.close];
  t -= PH.close; if (t < PH.settle) return ['settle', t / PH.settle];
  t -= PH.settle; return ['hold', t / PH.hold];
}

function enterPhase(name) {
  phaseNow = name;
  el.model.classList.toggle('is-settled', name === 'settle' || name === 'hold');
  el.model.classList.toggle('is-window', name === 'window');
  if (name !== 'settle' && name !== 'hold') el.model.classList.toggle('is-stamped', false);
  if (name === 'window') {
    // pot starts empty without animating back from full
    el.potFill.classList.add('is-reset'); setPot(0); void el.potFill.offsetWidth; el.potFill.classList.remove('is-reset');
    renderRows(); showReadout(false); placeLevel();
    el.phase.textContent = 'Window open';
  } else if (name === 'close') {
    showRowsProgress(1); setPot(R.total); setClock(0);
    B.v = 0; B.target = R.met ? B.x : refundX();
    el.phase.textContent = R.met ? 'Closing: one first buy' : 'Minimum not met';
  } else if (name === 'settle') {
    showSettledRows(); showReadout(true);
    el.phase.textContent = R.met ? 'Everyone paid one price' : 'Refunded: minimum not met';
    if (R.met) snapFrom(B.x, true);
  }
}

function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (!paused && !offscreen) {
    const t = (now - t0) % LOOP;
    const [name, p] = phaseAt(t);
    if (name !== phaseNow) { if (name === 'close') B.tilt0 = B.tilt || 0; enterPhase(name); }
    if (!reduce.matches) {
      if (name === 'window') B.tilt = -0.8 * Math.max(-1, Math.min(1, B.x / 85));
      else if (name === 'close') B.tilt = B.tilt0 * (1 - ease(Math.min(1, (p * PH.close) / 700)));
      else B.tilt = 0;
      el.lvl.style.setProperty('--tilt', B.tilt.toFixed(3) + 'deg');
    }
    if (name === 'window') {
      const sec = LANES[S.lane].windowMin * 60 * (1 - p);
      setClock(sec);
      showRowsProgress(p);
      const sum = commits.reduce((a, c) => a + (p >= c.at ? (c.rest ? c.sol * Math.min(1, (p - c.at) / (1 - c.at)) : c.sol * Math.min(1, (p - c.at) / 0.12)) : 0), 0);
      setPot(sum);
      // wander: commits nudge the bubble off centre
      const s = (now - t0) / 1000;
      B.target = 78 * Math.sin(s * 1.9) + 12 * Math.sin(s * 4.7);
    } else if (name === 'close') {
      // the price is being set: the bubble holds where the window left it
      if (R.met) { setBubble(B.x); return; }
    } else if (!R.met) {
      // refund: the opening never levels
    } else if (!B.snap) {
      B.target = 0;
    }
  }
  if (B.snap) { setBubble(snapAt(now)); return; }
  // spring (runs while paused too so a settle can finish)
  const a = -B.k * (B.x - B.target) - B.c * B.v;
  B.v += a * dt; B.x += B.v * dt;
  setBubble(B.x);
}

function showSettledNow() {
  // used when the visitor changes inputs or prefers reduced motion
  renderRows(); phaseNow = 'hold';
  el.model.classList.toggle('is-window', false);
  el.model.classList.add('is-settled');
  setPot(R.total); setClock(0);
  B.tilt = 0; el.lvl.style.setProperty('--tilt', '0deg');
  showSettledRows(); showReadout(true);
  el.phase.textContent = R.met ? 'Everyone paid one price' : 'Refunded: minimum not met';
  if (!R.met) { el.model.classList.remove('is-stamped'); B.snap = null; B.target = refundX(); }
  else if (Math.abs(B.x) > 1) { el.model.classList.remove('is-stamped'); B.target = 0; snapFrom(B.x, true); }
  else { B.target = 0; el.model.classList.add('is-stamped'); }
}

function setPaused(v) {
  paused = v;
  el.toggle.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-${v ? 'replay' : 'pause'}"/></svg>`;
  el.toggle.setAttribute('aria-label', v ? 'Run the drill again' : 'Pause the drill');
  if (v) pausedAt = performance.now();
}

el.toggle.addEventListener('click', () => {
  if (paused) { readout.setAttribute('aria-live', 'off'); t0 = performance.now(); phaseNow = ''; setPaused(false); }
  else setPaused(true);
});

const readout = $('#readout');
function onInput() {
  readout.setAttribute('aria-live', 'polite');
  compute(); setControlsUI(); setPaused(true); showSettledNow(); syncProof();
}
el.totalIn.addEventListener('input', () => { S.total = +el.totalIn.value; onInput(); });
el.mineIn.addEventListener('input', () => { S.mine = +el.mineIn.value; onInput(); });
$$('.ctl--split [data-wallets]').forEach((b) => b.addEventListener('click', () => {
  S.wallets = +b.dataset.wallets;
  $('#splitOut').textContent = S.wallets > 1 ? `${S.wallets} wallets` : '1 wallet';
  $$('.ctl--split [data-wallets]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  onInput();
}));
$$('.stepper [data-min]').forEach((b) => b.addEventListener('click', () => {
  S.minRaise = Math.min(150, Math.max(5, S.minRaise + +b.dataset.min)); onInput();
}));
function setLane(lane, restart) {
  S.lane = lane;
  $$('[data-lane]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.lane === lane)));
  $$('#strip [data-openings]').forEach((n) => { n.innerHTML = n.dataset[lane]; });
  compute(); setControlsUI(); syncProof();
  if (restart) { readout.setAttribute('aria-live', 'off'); t0 = performance.now(); phaseNow = ''; setPaused(false); }
  else { showSettledNow(); }
}
$$('.model .seg [data-lane]').forEach((b) => b.addEventListener('click', () => setLane(b.dataset.lane, true)));
$$('#rulesLane [data-lane]').forEach((b) => b.addEventListener('click', () => setLane(b.dataset.lane, false)));

compute(); setControlsUI(); renderRows();
// open on the payoff: the settled result shows for 3 s, then the drill replays from the window
showSettledNow(); B.x = 0;
t0 = performance.now() - (LOOP - 3000);
if (reduce.matches) setPaused(true);
requestAnimationFrame(frame);

new IntersectionObserver(([e]) => { offscreen = !e.isIntersecting; if (!offscreen && !paused) { /* keep phase */ } }, { threshold: 0.05 }).observe(el.model);

/* ---------- proof receipt + recompute ---------- */
const P = { escrow: $('#pEscrow'), buy: $('#pBuy'), claim: $('#pClaim'), vest: $('#pVest'), refund: $('#pRefund'), inp: $('#recalcIn'), out: $('#recalcOut') };
function syncProof() {
  P.escrow.textContent = `${fmt.sol(R.total)} SOL committed`;
  P.vest.textContent = `${LANES[S.lane].vestDays} days, linear`;
  if (R.met) {
    P.buy.textContent = `1 transaction, ${fmt.sol(R.used)} SOL`;
    P.claim.textContent = `commit ÷ ${fmt.sol(R.total)} × ${fmt.tok(R.tokens)}`;
    P.refund.textContent = R.overflow > 0 ? `${fmt.sol(R.overflow)} SOL above the cap, returned pro-rata` : 'Not triggered';
  } else {
    P.buy.textContent = 'Not made, minimum not met';
    P.claim.textContent = 'Nothing to claim';
    P.refund.textContent = `All ${fmt.sol(R.total)} SOL returned`;
  }
  recalc();
}
function recalc() {
  const v = parseFloat(String(P.inp.value).replace(',', '.'));
  if (!isFinite(v) || v <= 0) { P.out.textContent = 'Enter a commit in SOL'; return; }
  if (v > R.total) { P.out.textContent = `More than the ${fmt.sol(R.total)} SOL total`; return; }
  if (!R.met) { P.out.textContent = `${fmt.sol(v)} SOL refunded in full`; return; }
  P.out.textContent = `${v} ÷ ${fmt.sol(R.total)} × ${fmt.tok(R.tokens)} = ${fmt.tok((v / R.total) * R.tokens)} tokens`;
}
P.inp.addEventListener('input', recalc);
syncProof();

/* ---------- step story ---------- */
const story = { i: 0, t: 0, paused: false, vis: false, dur: 5600, last: 0 };
const tabs = $$('.story__steps [role="tab"]');
const panes = $$('.story__panes .pane');
const sToggle = $('#storyToggle');
function showStep(i) {
  story.i = i; story.t = 0;
  tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; t.querySelector('.prog').style.setProperty('--t', 0); });
  panes.forEach((p, k) => { p.hidden = k !== i; p.classList.toggle('is-on', k === i); });
  if (i === 1) startFeed();
}
tabs.forEach((t, k) => {
  t.addEventListener('click', () => { showStep(k); setStoryPaused(true); });
  t.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); setStoryPaused(true); showStep((k + 1) % tabs.length); tabs[story.i].focus(); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); setStoryPaused(true); showStep((k + tabs.length - 1) % tabs.length); tabs[story.i].focus(); }
  });
});
function setStoryPaused(v) {
  story.paused = v;
  sToggle.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-${v ? 'play' : 'pause'}"/></svg><span>${v ? 'Play' : 'Pause'}</span>`;
  sToggle.setAttribute('aria-label', v ? 'Play the steps' : 'Pause the steps');
}
sToggle.addEventListener('click', () => setStoryPaused(!story.paused));
if (reduce.matches) setStoryPaused(true);
function storyTick(now) {
  requestAnimationFrame(storyTick);
  const dt = story.last ? now - story.last : 0; story.last = now;
  if (story.paused || !story.vis) return;
  story.t += dt;
  const p = Math.min(1, story.t / story.dur);
  tabs[story.i].querySelector('.prog').style.setProperty('--t', p);
  if (p >= 1) showStep((story.i + 1) % tabs.length);
}
requestAnimationFrame(storyTick);
new IntersectionObserver(([e]) => { story.vis = e.isIntersecting; }, { threshold: 0.3 }).observe($('#story'));

// window feed (step 2): model commits trickle in under a countdown
let feedTimer = 0;
function startFeed() {
  clearInterval(feedTimer);
  const feed = $('#feed'), wt = $('#wTime');
  const amounts = [2.5, 0.4, 1.2, 5, 0.8, 3.1];
  const names = ['Wallet A', 'Wallet B', 'You', 'Wallet C', 'Dev', 'Wallet D'];
  feed.innerHTML = '';
  let n = 0, sec = 12 * 60 + 40;
  const add = () => {
    if (n >= amounts.length) return;
    const li = document.createElement('li'); li.className = 'is-new';
    li.innerHTML = `<span>${names[n]}</span><strong>${fmt.sol(amounts[n])} SOL</strong>`;
    feed.prepend(li); n++;
    while (feed.children.length > 5) feed.lastElementChild.remove();
  };
  add(); add(); add(); add();
  wt.textContent = '12:40';
  feedTimer = setInterval(() => {
    sec -= 7; wt.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    if (Math.random() < 0.9) add();
  }, 900);
}
// split proof numbers (step 4), from the same model
{
  const one = settle({ total: 40, mine: 5, wallets: 1, minRaise: 10 });
  const fifty = settle({ total: 40, mine: 5, wallets: 50, minRaise: 10 });
  $('#split1').textContent = fmt.int(one.myTokens);
  $('#split50').textContent = fmt.int(fifty.splitTotal);
}

// small level in step 2: the bubble drifts while the window is open
{
  const b2 = $('#bubble2'); let x = 0, v = 0, last = performance.now();
  const tick = (now) => {
    requestAnimationFrame(tick);
    if (b2.closest('[hidden]')) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const s = now / 1000;
    const target = reduce.matches ? 0 : 44 * Math.sin(s * 1.1) * Math.cos(s * 0.43) + 14 * Math.sin(s * 2.7);
    v += (-18 * (x - target) - 3.4 * v) * dt; x += v * dt;
    b2.style.setProperty('--b', x.toFixed(2)); b2.style.setProperty('--sq', squash(x));
  };
  requestAnimationFrame(tick);
}

/* ---------- art slots: an image that has not landed yet leaves its plate empty ---------- */
$$('img[data-art]').forEach((img) => {
  const miss = () => { if (img.dataset.fallback && !img.dataset.fell) { img.dataset.fell = 1; img.classList.remove('art__img--cut'); img.src = img.dataset.fallback; } else img.classList.add('is-missing'); };
  if (img.complete && !img.naturalWidth) miss(); else img.addEventListener('error', miss);
});

/* ---------- problem bars on view ---------- */
{ const io = new IntersectionObserver((es, o) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); o.unobserve(e.target); } }), { threshold: 0.4 });
  [$('#blocks')].forEach((n) => io.observe(n)); }

/* ---------- "Opens at launch" states ---------- */
const toast = $('#toast'), toastMsg = $('#toastMsg');
const MSG = {
  schedule: 'Scheduling opens once the commit program is audited and live. There is nothing to sign up for yet.',
};
let toastT = 0;
$$('.js-soon').forEach((b) => {
  const html = b.innerHTML;
  b.addEventListener('click', () => {
    toastMsg.textContent = MSG[b.dataset.soon];
    toast.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toast.hidden = true; }, 5200);
    b.classList.add('is-done'); b.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-clock"/></svg> Opens after audit`;
    setTimeout(() => { b.classList.remove('is-done'); b.innerHTML = html; }, 2400);
    const note = $('#soonNote'); if (b.closest('.endcard')) note.textContent = MSG[b.dataset.soon];
  });
});
$$('.js-run').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  if (!sheet.hidden) setMenu(false);
  const navH = $('.nav').getBoundingClientRect().height;
  const top = el.model.getBoundingClientRect().top + scrollY - navH - 16;
  scrollTo({ top, behavior: reduce.matches ? 'auto' : 'smooth' });
  setTimeout(() => el.totalIn.focus({ preventScroll: true }), reduce.matches ? 0 : 500);
}));
$('#toastClose').addEventListener('click', () => { toast.hidden = true; });

/* ---------- nav ---------- */
const nav = $('.nav'), menuBtn = $('.nav__menu'), sheet = $('#sheet');
addEventListener('scroll', () => nav.classList.toggle('is-scrolled', scrollY > 8), { passive: true });
function setMenu(open) {
  if (open) toast.hidden = true;
  sheet.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-${open ? 'x' : 'menu'}"/></svg>`;
  menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
}
menuBtn.addEventListener('click', () => setMenu(sheet.hidden));
$$('#sheet a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
addEventListener('keydown', (e) => { if (e.key === 'Escape') { setMenu(false); toast.hidden = true; } });

/* ---------- end card: the bubble settles once on view ---------- */
{
  const be = $('#bubbleEnd');
  if (be) {
    const unit = () => 1 / Math.max(1, 0.0011492 * be.closest('.lvl').getBoundingClientRect().width);
    const lv = be.closest('.lvl');
    const put = (x) => { be.style.setProperty('--b', x.toFixed(2)); be.style.setProperty('--sq', squash(x)); lv.style.setProperty('--tilt', (reduce.matches ? 0 : -0.8 * Math.max(-1, Math.min(1, x / 85))).toFixed(3) + 'deg'); };
    const run = () => {
      if (reduce.matches) { put(0); return; }
      const x0 = -72, px = unit(), a = 6 * px, b = -2 * px, t0 = performance.now(), dur = 1500;
      const step = (now) => {
        const q = Math.min(1, (now - t0) / dur);
        let x;
        if (q < 0.62) x = x0 + (a - x0) * ease(q / 0.62);
        else if (q < 0.84) x = a + (b - a) * ease((q - 0.62) / 0.22);
        else x = b + (0 - b) * ease((q - 0.84) / 0.16);
        put(q >= 1 ? 0 : x);
        if (q < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    new IntersectionObserver((es, o) => es.forEach((e) => { if (e.isIntersecting) { o.disconnect(); setTimeout(run, 250); } }), { threshold: 0.6 }).observe(be.closest('.art'));
  }
}
