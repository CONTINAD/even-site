// EVEN opening model. Real math, model inputs. Not data.
// Curve: constant product with virtual reserves (the shape pump.fun and Meteora DBC curves use).
// The numbers below are the model's assumptions and are printed on the page next to the results.

export const CURVE = {
  vSol: 300,              // virtual SOL reserve at creation (model)
  vTok: 1_073_000_000,    // virtual token reserve at creation (model)
  supply: 1_000_000_000,  // total supply
  fee: 0.0125,            // 1.25% trade fee on the one opening buy (proposed)
  capFrac: 0.25,          // the opening takes at most 25% of supply
};

export const LANES = {
  openings: { label: 'Openings', windowMin: 15, vestDays: 30 },
  flagship: { label: 'Flagship', windowMin: 60, vestDays: 90 },
};

const k = CURVE.vSol * CURVE.vTok;

// Tokens bought by one aggregate buy of `gross` SOL (fee taken first).
export function tokensOut(gross) {
  const net = gross * (1 - CURVE.fee);
  return CURVE.vTok - k / (CURVE.vSol + net);
}

// Gross SOL at which the opening buy reaches the cap.
export function capSol() {
  const capTok = CURVE.supply * CURVE.capFrac;
  const net = k / (CURVE.vTok - capTok) - CURVE.vSol;
  return net / (1 - CURVE.fee);
}

// Price per token of the very first token on the curve, for comparison.
export function spotPrice() {
  return CURVE.vSol / CURVE.vTok;
}

/**
 * Settle an opening.
 * total: SOL committed by everyone (including you and the dev)
 * mine: your SOL, wallets: how many wallets you split it across
 * minRaise: refund threshold
 */
export function settle({ total, mine, wallets = 1, minRaise }) {
  total = Math.max(total, mine);
  const cap = capSol();
  if (total < minRaise) {
    return {
      met: false, total, cap, used: 0, tokens: 0, price: 0,
      overflow: 0, refundAll: total, mine, wallets,
      myTokens: 0, myRefund: mine, perWallet: { sol: mine / wallets, tokens: 0 },
      share: total ? mine / total : 0, capUsed: 0,
    };
  }
  const used = Math.min(total, cap);
  const tokens = tokensOut(used);
  const price = used / tokens; // SOL per token, fee included, same for every committer
  const overflow = total - used;
  const share = mine / total;
  const myTokens = share * tokens;
  const myRefund = share * overflow;
  // Split across N wallets: each wallet commits mine / N and is allocated pro-rata.
  const perSol = mine / wallets;
  const perTokens = (perSol / total) * tokens;
  return {
    met: true, total, cap, used, tokens, price, overflow, mine, wallets,
    myTokens, myRefund, share,
    perWallet: { sol: perSol, tokens: perTokens },
    splitTotal: perTokens * wallets,
    capUsed: tokens / CURVE.supply,
  };
}

// Deterministic model commits that add up to `total`, for the drill.
// They are labelled as model rows on the page.
export function modelCommits(total, mine, dev) {
  const rest = Math.max(total - mine - dev, 0);
  const weights = [0.34];
  const named = weights.map((w, i) => ({ who: `Wallet ${'A'[i]}`, sol: rest * w }));
  const others = rest * (1 - weights.reduce((a, b) => a + b, 0));
  return [
    { who: 'You', sol: mine, you: true },
    { who: 'Dev', sol: dev, dev: true },
    ...named,
    { who: 'Others', sol: others, rest: true },
  ];
}

// Formatting helpers
export const fmt = {
  sol(v, d = 2) { return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); },
  int(v) { return Math.round(v).toLocaleString('en-US'); },
  pct(v, d = 1) { return (v * 100).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%'; },
  // price as SOL per 1M tokens
  perM(price) { return (price * 1e6).toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 }); },
  tok(v) {
    if (v >= 1e6) return (v / 1e6).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + 'M';
    return Math.round(v).toLocaleString('en-US');
  },
};
