import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weightedScore, priceScore, leadTimeScore, deliveryScoreFromDates, historyFor, rankQuotations } from '../src/services/scoring.js';

test('weighted score matches the proposal example (95, 85, 90 → 90.25)', () => {
  assert.equal(weightedScore({ price: 95, quality: 85, delivery: 90 }), 90.25);
});

test('weights must add up to 100', () => {
  assert.throws(() => weightedScore({ price: 1, quality: 1, delivery: 1 }, { price: 50, quality: 30, delivery: 30 }));
});

test('price score gives the cheapest quotation 100', () => {
  assert.equal(priceScore(1000, 1000), 100);
  assert.equal(priceScore(1250, 1000), 80);
});

test('lead time score rewards faster delivery', () => {
  assert.equal(leadTimeScore(3, 3), 100);
  assert.equal(leadTimeScore(6, 3), 50);
});

test('delivery score loses 10 points per day late', () => {
  assert.equal(deliveryScoreFromDates('2026-01-10', '2026-01-09'), 100);
  assert.equal(deliveryScoreFromDates('2026-01-10', '2026-01-13'), 70);
  assert.equal(deliveryScoreFromDates('2026-01-10', '2026-02-20'), 0);
});

test('history falls back from own evaluations to platform to neutral', () => {
  assert.equal(historyFor({ count: 2, quality: 90, delivery: 80 }, { count: 9, quality: 50, delivery: 50 }).source, 'own');
  assert.equal(historyFor({ count: 0 }, { count: 3, quality: 60, delivery: 60 }).source, 'platform');
  assert.deepEqual(historyFor(null, null), { quality: 70, delivery: 70, count: 0, source: 'none' });
});

test('ranking can prefer a better supplier over the cheapest one', () => {
  const h = (quality, delivery) => ({ quality, delivery, count: 3, source: 'own' });
  const { ranked, recommendation } = rankQuotations([
    { id: 'cheap', supplier_name: 'Cheap Co', total_amount: 9000, delivery_days: 7, history: h(60, 55) },
    { id: 'good', supplier_name: 'Good Co', total_amount: 9500, delivery_days: 3, history: h(95, 98) },
  ]);
  assert.equal(ranked[0].id, 'good');
  assert.equal(recommendation.quotation_id, 'good');
  assert.ok(recommendation.reasons.some((r) => r.includes('more than the cheapest')));
});
