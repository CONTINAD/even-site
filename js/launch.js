// Launch panel: the $EVEN contract and X link come from launch.json (edit it on GitHub, no code change).
// Like Corvin, a pasted CA stays hidden until the coin's pump.fun bonding curve exists on chain,
// then shows by itself: open pages re-check every 15s. "show": true skips the wait.
const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
// publicnode answers browsers (CORS); api.mainnet-beta returns 403 to web pages
const RPC = 'https://solana-rpc.publicnode.com';
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const isAddr = (s) => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) && b58d(s).length === 32;

function b58d(s) {
  let n = 0n; for (const c of s) { const i = B58.indexOf(c); if (i < 0) return new Uint8Array(); n = n * 58n + BigInt(i); }
  const out = []; while (n > 0n) { out.unshift(Number(n & 255n)); n >>= 8n; }
  for (const c of s) { if (c === '1') out.unshift(0); else break; }
  return Uint8Array.from(out);
}
function b58e(bytes) {
  let n = 0n; for (const b of bytes) n = n * 256n + BigInt(b);
  let s = ''; while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b === 0) s = '1' + s; else break; }
  return s;
}
// ed25519 point check: a program-derived address must NOT be on the curve
const P = 2n ** 255n - 19n;
const mod = (a) => { const r = a % P; return r < 0n ? r + P : r; };
const pow = (b, e) => { let r = 1n; b = mod(b); while (e > 0n) { if (e & 1n) r = r * b % P; b = b * b % P; e >>= 1n; } return r; };
const inv = (a) => pow(a, P - 2n);
const D = mod(-121665n * inv(121666n));
function onCurve(bytes) {
  const b = Uint8Array.from(bytes); const sign = b[31] >> 7; b[31] &= 0x7f;
  let y = 0n; for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(b[i]);
  if (y >= P) return false;
  const y2 = y * y % P, x2 = mod((y2 - 1n) * inv(mod(D * y2 + 1n)));
  if (x2 === 0n) return sign === 0;
  return pow(x2, (P - 1n) / 2n) === 1n;
}
async function bondingCurve(mint) {
  const enc = new TextEncoder(), prog = b58d(PUMP), m = b58d(mint), seed = enc.encode('bonding-curve'), tail = enc.encode('ProgramDerivedAddress');
  for (let bump = 255; bump >= 0; bump--) {
    const buf = new Uint8Array(seed.length + m.length + 1 + prog.length + tail.length); let o = 0;
    for (const part of [seed, m, Uint8Array.of(bump), prog, tail]) { buf.set(part, o); o += part.length; }
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
    if (!onCurve(h)) return b58e(h);
  }
  throw new Error('no pda');
}
async function dex(ca) {
  const r = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${ca}`, { signal: AbortSignal.timeout(8000) });
  const j = await r.json();
  return (j.pairs || []).filter((p) => p.chainId === 'solana').sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0] || null;
}
async function curveLive(ca) {
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [await bondingCurve(ca), { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }] }) });
  const v = (await r.json()).result?.value;
  return !!(v && v.owner === PUMP);
}
const usd = (n) => n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${Math.round(n)}`;

export async function initLaunch() {
  const box = document.querySelector('[data-ca]'); if (!box) return;
  let cfg = {};
  try { cfg = await (await fetch(`launch.json?t=${Date.now()}`, { cache: 'no-store' })).json(); } catch { return; }
  const tick = '$' + String(cfg.ticker || 'EVEN').replace(/^\$/, '').toUpperCase();
  box.querySelectorAll('[data-ca-tick]').forEach((el) => { el.textContent = tick; });
  const x = /^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/?$/.test(cfg.x || '') ? cfg.x : '';
  if (x) {
    document.querySelectorAll('[data-x]').forEach((a) => { a.href = x; a.hidden = false; });
    const note = box.querySelector('[data-ca-note]'); if (note) { note.textContent = 'Only trust the address shown here or on '; const a = document.createElement('a'); a.href = x; a.rel = 'noopener'; a.target = '_blank'; a.textContent = 'our X'; note.append(a, '.'); }
  }
  const ca = String(cfg.ca || '').trim();
  if (!isAddr(ca)) return;

  let shown = false;
  const reveal = async () => {
    shown = true;
    box.classList.add('is-live');
    box.querySelector('[data-ca-state]').textContent = 'Live on pump.fun';
    box.querySelector('[data-ca-v]').textContent = ca;
    const copy = box.querySelector('[data-ca-copy]'); copy.disabled = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(ca); } catch { const t = document.createElement('textarea'); t.value = ca; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
      copy.classList.add('is-done'); copy.querySelector('span').textContent = 'Copied';
      setTimeout(() => { copy.classList.remove('is-done'); copy.querySelector('span').textContent = 'Copy'; }, 1400);
    });
    const links = { 'data-ca-sol': `https://solscan.io/token/${ca}`, 'data-ca-pump': `https://pump.fun/coin/${ca}`, 'data-ca-chart': `https://dexscreener.com/solana/${ca}` };
    for (const [attr, href] of Object.entries(links)) box.querySelectorAll(`[${attr}]`).forEach((a) => { a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.removeAttribute('aria-disabled'); a.hidden = false; });
    const foot = document.querySelector('[data-foot-status]');
    if (foot) foot.textContent = `is at concept stage. No launchpad program is deployed and there are no openings yet. ${tick} is the project's coin on pump.fun. Fees are a proposal. Nothing here is financial advice.`;
    // live market cap from DexScreener, refreshed every 30s while the tab is open
    const mc = box.querySelector('[data-ca-mc]');
    const paint = async () => {
      if (document.hidden) return;
      try { const p = await dex(ca); if (p && (p.marketCap || p.fdv)) { const ch = p.priceChange?.h24; mc.textContent = `MC ${usd(p.marketCap || p.fdv)}${ch != null ? ` · 24h ${ch > 0 ? '+' : ''}${(+ch).toFixed(1)}%` : ''}`; mc.hidden = false; } } catch { /* keep the last value */ }
    };
    paint(); setInterval(paint, 30000);
  };
  const check = async () => {
    if (shown) return true;
    try { if (await dex(ca)) { await reveal(); return true; } } catch { /* try the chain */ }
    try { if (await curveLive(ca)) { await reveal(); return true; } } catch { /* next tick */ }
    return false;
  };
  if (cfg.show === true) return reveal();
  if (await check()) return;
  const t = setInterval(async () => { if (!document.hidden && await check()) clearInterval(t); }, 15000);
}
