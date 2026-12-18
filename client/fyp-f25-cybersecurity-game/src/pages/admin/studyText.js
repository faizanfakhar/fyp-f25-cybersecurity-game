// Plain-language result of the paired t-test, for the admin study page and the report.

/** One sentence for the report, from the t-test. */
export function verdict(t) {
  if (!t) return "Fewer than two participants have finished both tests: no test yet.";
  if (t.t === null) return `All ${t.n} participants changed by the same amount (${t.meanDiff}); a t-test needs variation.`;
  const dir = t.meanDiff > 0 ? "higher" : "lower";
  return `Post-test scores were ${dir} by ${Math.abs(t.meanDiff)} points on average (paired t(${t.df}) = ${t.t}, ${t.p < 0.001 ? "p < 0.001" : `p = ${t.p}`}, Cohen's dz = ${t.cohenDz}): ${t.significant ? "a statistically significant difference at α = 0.05." : "not statistically significant at α = 0.05."}`;
}
