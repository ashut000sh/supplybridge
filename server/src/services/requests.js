import { query, many } from '../db.js';
import { historyFor, rankQuotations } from './scoring.js';

/** Automatically close open requests whose quotation deadline has passed. */
export async function closeExpiredRequests() {
  await query(`UPDATE purchase_requests SET status = 'closed', updated_at = now()
                WHERE status = 'open' AND deadline < now()`);
}

/** Build the quotation comparison and recommendation for a buyer's request. */
export async function buildComparison(requestId, buyerOrgId, weights) {
  const items = await many(
    'SELECT id, product_name, specifications, quantity, unit FROM purchase_request_items WHERE request_id = $1 ORDER BY position',
    [requestId]);
  const quotes = await many(
    `SELECT q.id, q.reference, q.status, q.delivery_days, q.valid_until, q.payment_terms, q.notes, q.total_amount,
            q.submitted_at, q.supplier_organization_id, o.name AS supplier_name, o.city AS supplier_city,
            (SELECT json_agg(json_build_object('request_item_id', qi.request_item_id, 'unit_price', qi.unit_price,
                     'quantity', qi.quantity, 'notes', qi.notes))
               FROM quotation_items qi WHERE qi.quotation_id = q.id) AS items,
            (SELECT json_build_object('count', count(*), 'quality', avg(quality_score), 'delivery', avg(delivery_score))
               FROM supplier_evaluations e WHERE e.supplier_organization_id = q.supplier_organization_id
                AND e.buyer_organization_id = $2) AS own_history,
            (SELECT json_build_object('count', count(*), 'quality', avg(quality_score), 'delivery', avg(delivery_score))
               FROM supplier_evaluations e WHERE e.supplier_organization_id = q.supplier_organization_id) AS platform_history
       FROM quotations q JOIN organizations o ON o.id = q.supplier_organization_id
      WHERE q.request_id = $1 AND q.status <> 'withdrawn'
      ORDER BY q.submitted_at`, [requestId, buyerOrgId]);

  const today = new Date().toISOString().slice(0, 10);
  const prepared = quotes.map((q) => {
    const toHist = (h) => (h ? { count: Number(h.count), quality: Number(h.quality), delivery: Number(h.delivery) } : null);
    return {
      ...q,
      total_amount: Number(q.total_amount),
      items: q.items || [],
      expired: Boolean(q.valid_until && q.valid_until < today),
      history: historyFor(toHist(q.own_history), toHist(q.platform_history)),
      own_history: undefined,
      platform_history: undefined,
    };
  });
  const eligible = prepared.filter((q) => !q.expired);
  const { ranked, recommendation } = rankQuotations(eligible, weights);
  const expired = prepared.filter((q) => q.expired).map((q) => ({ ...q, rank: null, total_score: null, scores: null }));
  const totals = eligible.map((q) => q.total_amount);
  return {
    items,
    weights,
    quotations: [...ranked, ...expired],
    recommendation,
    summary: {
      count: prepared.length,
      lowest: totals.length ? Math.min(...totals) : null,
      highest: totals.length ? Math.max(...totals) : null,
      average: totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : null,
    },
  };
}
