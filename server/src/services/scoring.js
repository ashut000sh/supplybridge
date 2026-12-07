/**
 * SupplyBridge supplier evaluation engine.
 *
 *   Supplier Score = (P × wP) + (Q × wQ) + (D × wD)      with wP + wQ + wD = 100 %
 *
 * P – price score: lowest compliant total ÷ this quotation's total × 100
 * Q – quality score: average quality rating from completed orders
 *     (this buyer's own evaluations first, otherwise platform average, otherwise neutral)
 * D – delivery score: 60 % delivery history + 40 % promised lead time
 *     (fastest promised lead time ÷ this lead time × 100)
 *
 * The result is advisory: buyers always make the final decision.
 */

export const DEFAULT_WEIGHTS = { price: 40, quality: 35, delivery: 25 };
export const NEUTRAL_SCORE = 70;

const round2 = (n) => Math.round(n * 100) / 100;
const clamp = (n) => Math.max(0, Math.min(100, n));

export function weightedScore({ price, quality, delivery }, weights = DEFAULT_WEIGHTS) {
  const total = weights.price + weights.quality + weights.delivery;
  if (Math.abs(total - 100) > 0.001) throw new Error('Weights must add up to 100');
  return round2((price * weights.price + quality * weights.quality + delivery * weights.delivery) / 100);
}

export function priceScore(total, lowestTotal) {
  if (!(total > 0)) return 100;
  return round2(clamp((lowestTotal / total) * 100));
}

export function leadTimeScore(days, fastestDays) {
  if (days <= 0) return 100;
  return round2(clamp((Math.max(fastestDays, 0.5) / days) * 100));
}

/** On-time delivery earns 100; each day late removes 10 points. */
export function deliveryScoreFromDates(expected, received) {
  if (!expected || !received) return 100;
  const days = Math.round((new Date(received) - new Date(expected)) / 86400000);
  return days <= 0 ? 100 : clamp(100 - days * 10);
}

/** Pick the history to use for a supplier: buyer's own, then platform, then neutral. */
export function historyFor(own, platform) {
  if (own && own.count > 0) {
    return { quality: own.quality, delivery: own.delivery, count: own.count, source: 'own' };
  }
  if (platform && platform.count > 0) {
    return { quality: platform.quality, delivery: platform.delivery, count: platform.count, source: 'platform' };
  }
  return { quality: NEUTRAL_SCORE, delivery: NEUTRAL_SCORE, count: 0, source: 'none' };
}

/**
 * Rank quotations.
 * @param quotes   [{ id, supplier_name, total_amount, delivery_days, history: {quality, delivery, count, source} }]
 * @param weights  { price, quality, delivery }
 */
export function rankQuotations(quotes, weights = DEFAULT_WEIGHTS) {
  if (!quotes.length) return { ranked: [], recommendation: null };
  const lowest = Math.min(...quotes.map((q) => q.total_amount));
  const fastest = Math.min(...quotes.map((q) => q.delivery_days));

  const scored = quotes.map((q) => {
    const h = q.history;
    const price = priceScore(q.total_amount, lowest);
    const quality = round2(h.quality);
    const lead = leadTimeScore(q.delivery_days, fastest);
    const delivery = round2(h.delivery * 0.6 + lead * 0.4);
    const scores = { price, quality, delivery, lead_time: lead };
    return { ...q, scores, total_score: weightedScore({ price, quality, delivery }, weights) };
  });

  scored.sort((a, b) => b.total_score - a.total_score || a.total_amount - b.total_amount);
  scored.forEach((q, i) => { q.rank = i + 1; });

  const best = scored[0];
  return { ranked: scored, recommendation: { quotation_id: best.id, reasons: explain(best, scored, weights) } };
}

function explain(best, all, weights) {
  const reasons = [];
  const name = best.supplier_name;
  reasons.push(`${name} has the highest weighted score (${best.total_score.toFixed(2)}) using your weights `
    + `of price ${weights.price}%, quality ${weights.quality}% and delivery ${weights.delivery}%.`);
  const others = all.filter((q) => q.id !== best.id);
  if (!others.length) {
    reasons.push('It is the only valid quotation received, so compare it with your budget before awarding.');
    return reasons;
  }
  const cheapest = all.reduce((a, b) => (b.total_amount < a.total_amount ? b : a));
  if (cheapest.id === best.id) {
    reasons.push('It offers the lowest total price of all quotations.');
  } else {
    const diff = best.total_amount - cheapest.total_amount;
    const pct = ((diff / cheapest.total_amount) * 100).toFixed(1);
    reasons.push(`It costs ${pct}% more than the cheapest offer (${cheapest.supplier_name}), `
      + 'but its quality and delivery record outweigh the price difference.');
  }
  const bestQuality = Math.max(...all.map((q) => q.scores.quality));
  if (best.scores.quality === bestQuality) reasons.push('It has the strongest quality record among the bidders.');
  const bestDelivery = Math.max(...all.map((q) => q.scores.delivery));
  if (best.scores.delivery === bestDelivery) reasons.push('It has the best delivery performance score.');
  if (best.history.source === 'none') {
    reasons.push('Note: this supplier has no completed orders yet, so a neutral quality and delivery score of 70 was used.');
  } else if (best.history.source === 'platform') {
    reasons.push(`Quality and delivery scores use the platform average from ${best.history.count} completed order(s), `
      + 'because you have not evaluated this supplier yet.');
  } else {
    reasons.push(`Quality and delivery scores are based on your own ${best.history.count} evaluation(s) of this supplier.`);
  }
  const runnerUp = others[0];
  if (runnerUp && best.total_score - runnerUp.total_score < 2) {
    reasons.push(`The margin over ${runnerUp.supplier_name} is small (${(best.total_score - runnerUp.total_score).toFixed(2)} points); `
      + 'consider reviewing both offers.');
  }
  return reasons;
}
