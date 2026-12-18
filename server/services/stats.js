// ============================================================
// services/stats.js — descriptive statistics and the paired
// t-test for the pre/post awareness study (Phase 10). Plain
// maths, no dependencies, unit-tested against textbook values.
// ============================================================

const round = (x, digits = 4) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10 ** digits) / 10 ** digits);

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/** Sample standard deviation (n − 1). */
const sd = (xs) => {
  if (xs.length < 2) return null;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
};

const describe = (xs) => ({ n: xs.length, mean: round(mean(xs), 3), median: round(median(xs), 3), sd: round(sd(xs), 3), min: xs.length ? Math.min(...xs) : null, max: xs.length ? Math.max(...xs) : null });

// ── Student's t distribution ─────────────────────────────────

/** ln Γ(x), Lanczos approximation (g = 7, n = 9). */
const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];
const logGamma = (x) => {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  const z = x - 1;
  let a = LANCZOS[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i += 1) a += LANCZOS[i] / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
};

/** Continued fraction for the incomplete beta function (Numerical Recipes betacf). */
const betaContinuedFraction = (a, b, x) => {
  const MAX_ITER = 300;
  const EPS = 3e-14;
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAX_ITER; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
};

/** Regularised incomplete beta I_x(a, b). */
const incompleteBeta = (x, a, b) => {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (front * betaContinuedFraction(a, b, x)) / a : 1 - (front * betaContinuedFraction(b, a, 1 - x)) / b;
};

/** Two-tailed p-value of a t statistic with df degrees of freedom. */
const tTwoTailedP = (t, df) => {
  if (!Number.isFinite(t)) return 0;
  return incompleteBeta(df / (df + t * t), df / 2, 0.5);
};

/**
 * Paired t-test on matched pre / post scores.
 * @returns {{ n, meanDiff, sdDiff, t, df, p, cohenDz, significant } | null}
 *   null below 2 pairs; t and p are null when every difference is equal
 *   (no variance), with meanDiff still reported.
 */
const pairedTTest = (pre, post, alpha = 0.05) => {
  if (pre.length !== post.length) throw new Error("pairedTTest: pre and post must have the same length");
  const n = pre.length;
  if (n < 2) return null;
  const diffs = post.map((p, i) => p - pre[i]);
  const md = mean(diffs);
  const s = sd(diffs);
  if (!s) {
    return { n, meanDiff: round(md, 3), sdDiff: 0, t: null, df: n - 1, p: null, cohenDz: null, significant: null };
  }
  const t = md / (s / Math.sqrt(n));
  const p = tTwoTailedP(t, n - 1);
  return { n, meanDiff: round(md, 3), sdDiff: round(s, 3), t: round(t, 3), df: n - 1, p: round(p, 4), cohenDz: round(md / s, 3), significant: p < alpha };
};

module.exports = { mean, median, sd, describe, logGamma, incompleteBeta, tTwoTailedP, pairedTTest, round };
