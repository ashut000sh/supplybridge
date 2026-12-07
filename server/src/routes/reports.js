import { Router } from 'express';
import { one, many } from '../db.js';
import { requireBuyer, requireSupplier } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import { str } from '../utils/validate.js';

const router = Router();
const SPEND_STATUSES = `('approved', 'dispatched', 'received', 'completed')`;

const monthsSeries = (orgColumn) => `
  WITH months AS (
    SELECT to_char(d, 'YYYY-MM') AS month, to_char(d, 'Mon YY') AS label
      FROM generate_series(date_trunc('month', current_date) - interval '5 months', date_trunc('month', current_date), interval '1 month') d
  )
  SELECT m.month, m.label, coalesce(sum(po.total_amount), 0) AS amount, count(po.id) AS orders
    FROM months m LEFT JOIN purchase_orders po
      ON to_char(po.order_date, 'YYYY-MM') = m.month AND po.${orgColumn} = $1 AND po.status IN ${SPEND_STATUSES}
   GROUP BY m.month, m.label ORDER BY m.month`;

router.get('/buyer', requireBuyer, asyncHandler(async (req, res) => {
  const id = req.org.id;
  const [kpis, byMonth, bySupplier, statusCounts, rankings, recent, savings] = await Promise.all([
    one(`SELECT
           (SELECT coalesce(sum(total_amount), 0) FROM purchase_orders WHERE buyer_organization_id = $1 AND status IN ${SPEND_STATUSES}) AS total_spend,
           (SELECT count(*) FROM purchase_orders WHERE buyer_organization_id = $1 AND status <> 'cancelled') AS order_count,
           (SELECT count(*) FROM purchase_requests WHERE buyer_organization_id = $1 AND status = 'open') AS open_requests,
           (SELECT count(*) FROM purchase_orders WHERE buyer_organization_id = $1 AND status = 'pending_approval') AS pending_approvals,
           (SELECT count(*) FROM purchase_orders WHERE buyer_organization_id = $1 AND status IN ('approved', 'dispatched')) AS in_progress,
           (SELECT count(*) FROM supplier_relationships WHERE buyer_organization_id = $1 AND status = 'active') AS active_suppliers,
           (SELECT round(avg(total_score), 2) FROM supplier_evaluations WHERE buyer_organization_id = $1) AS avg_supplier_score,
           (SELECT round(100.0 * count(*) FILTER (WHERE received_date <= expected_delivery_date) / nullif(count(*), 0), 1)
              FROM purchase_orders WHERE buyer_organization_id = $1 AND received_date IS NOT NULL) AS on_time_rate`, [id]),
    many(monthsSeries('buyer_organization_id'), [id]),
    many(`SELECT s.name, sum(po.total_amount) AS amount, count(*) AS orders
            FROM purchase_orders po JOIN organizations s ON s.id = po.supplier_organization_id
           WHERE po.buyer_organization_id = $1 AND po.status IN ${SPEND_STATUSES}
           GROUP BY s.name ORDER BY amount DESC LIMIT 6`, [id]),
    many(`SELECT status, count(*) AS count FROM purchase_orders WHERE buyer_organization_id = $1 GROUP BY status`, [id]),
    many(`SELECT s.id, s.name, s.city, count(e.id) AS evaluations,
                 round(avg(e.total_score), 2) AS total_score, round(avg(e.price_score), 2) AS price_score,
                 round(avg(e.quality_score), 2) AS quality_score, round(avg(e.delivery_score), 2) AS delivery_score,
                 (SELECT coalesce(sum(po.total_amount), 0) FROM purchase_orders po WHERE po.buyer_organization_id = $1
                    AND po.supplier_organization_id = s.id AND po.status IN ${SPEND_STATUSES}) AS spend,
                 (SELECT round(100.0 * count(*) FILTER (WHERE po.received_date <= po.expected_delivery_date) / nullif(count(*), 0), 1)
                    FROM purchase_orders po WHERE po.buyer_organization_id = $1 AND po.supplier_organization_id = s.id
                     AND po.received_date IS NOT NULL) AS on_time_rate
            FROM supplier_evaluations e JOIN organizations s ON s.id = e.supplier_organization_id
           WHERE e.buyer_organization_id = $1
           GROUP BY s.id, s.name, s.city ORDER BY total_score DESC`, [id]),
    many(`SELECT po.id, po.reference, po.status, po.total_amount, po.order_date, s.name AS supplier_name
            FROM purchase_orders po JOIN organizations s ON s.id = po.supplier_organization_id
           WHERE po.buyer_organization_id = $1 ORDER BY po.created_at DESC LIMIT 6`, [id]),
    // Savings = average of all valid quotations minus the accepted quotation, per awarded request.
    one(`SELECT coalesce(sum(avg_quote - accepted), 0) AS amount, count(*) AS requests
           FROM (SELECT pr.id,
                        (SELECT avg(q.total_amount) FROM quotations q WHERE q.request_id = pr.id AND q.status IN ('accepted', 'rejected')) AS avg_quote,
                        (SELECT q.total_amount FROM quotations q WHERE q.request_id = pr.id AND q.status = 'accepted') AS accepted
                   FROM purchase_requests pr
                  WHERE pr.buyer_organization_id = $1 AND pr.status = 'awarded') t
          WHERE accepted IS NOT NULL`, [id]),
  ]);
  res.json({ kpis: { ...kpis, savings: savings.amount, savings_requests: savings.requests },
    spend_by_month: byMonth, spend_by_supplier: bySupplier, status_counts: statusCounts, supplier_rankings: rankings, recent_orders: recent });
}));

router.get('/price-trend', requireBuyer, asyncHandler(async (req, res) => {
  const items = await many(
    `SELECT poi.product_description AS name, poi.unit, count(*) AS purchases
       FROM purchase_order_items poi JOIN purchase_orders po ON po.id = poi.order_id
      WHERE po.buyer_organization_id = $1 AND po.status IN ${SPEND_STATUSES}
      GROUP BY poi.product_description, poi.unit ORDER BY purchases DESC, name LIMIT 50`, [req.org.id]);
  const item = str(req.query.item, 'Item', { max: 160 }) || items[0]?.name || null;
  const points = item ? await many(
    `SELECT po.order_date AS date, po.reference, s.name AS supplier_name, poi.unit_price, poi.quantity, poi.unit
       FROM purchase_order_items poi JOIN purchase_orders po ON po.id = poi.order_id
       JOIN organizations s ON s.id = po.supplier_organization_id
      WHERE po.buyer_organization_id = $1 AND po.status IN ${SPEND_STATUSES} AND poi.product_description = $2
      ORDER BY po.order_date, po.created_at`, [req.org.id, item]) : [];
  res.json({ items, item, points });
}));

router.get('/supplier', requireSupplier, asyncHandler(async (req, res) => {
  const id = req.org.id;
  const [kpis, byMonth, customers, rating, recentQuotes] = await Promise.all([
    one(`SELECT
           (SELECT coalesce(sum(total_amount), 0) FROM purchase_orders WHERE supplier_organization_id = $1 AND status IN ${SPEND_STATUSES}) AS revenue,
           (SELECT count(*) FROM purchase_orders WHERE supplier_organization_id = $1 AND status IN ${SPEND_STATUSES}) AS order_count,
           (SELECT count(*) FROM purchase_orders WHERE supplier_organization_id = $1 AND status = 'approved') AS to_dispatch,
           (SELECT count(*) FROM request_invitations ri JOIN purchase_requests pr ON pr.id = ri.request_id
             WHERE ri.supplier_organization_id = $1 AND pr.status = 'open'
               AND NOT EXISTS (SELECT 1 FROM quotations q WHERE q.request_id = pr.id AND q.supplier_organization_id = $1 AND q.status = 'submitted')) AS open_invitations,
           (SELECT count(*) FROM quotations WHERE supplier_organization_id = $1 AND status <> 'withdrawn') AS quotes_submitted,
           (SELECT round(100.0 * count(*) FILTER (WHERE status = 'accepted') / nullif(count(*) FILTER (WHERE status IN ('accepted', 'rejected')), 0), 1)
              FROM quotations WHERE supplier_organization_id = $1) AS win_rate,
           (SELECT count(*) FROM supplier_relationships WHERE supplier_organization_id = $1 AND status = 'active') AS customers,
           (SELECT count(*) FROM supplier_relationships WHERE supplier_organization_id = $1 AND status = 'pending') AS pending_connections`, [id]),
    many(monthsSeries('supplier_organization_id'), [id]),
    many(`SELECT b.name, sum(po.total_amount) AS amount, count(*) AS orders
            FROM purchase_orders po JOIN organizations b ON b.id = po.buyer_organization_id
           WHERE po.supplier_organization_id = $1 AND po.status IN ${SPEND_STATUSES}
           GROUP BY b.name ORDER BY amount DESC LIMIT 6`, [id]),
    one(`SELECT count(*) AS count, round(avg(total_score), 2) AS total, round(avg(quality_score), 2) AS quality,
                round(avg(delivery_score), 2) AS delivery, round(avg(price_score), 2) AS price
           FROM supplier_evaluations WHERE supplier_organization_id = $1`, [id]),
    many(`SELECT q.id, q.reference, q.status, q.total_amount, q.updated_at, pr.title AS request_title, b.name AS buyer_name
            FROM quotations q JOIN purchase_requests pr ON pr.id = q.request_id JOIN organizations b ON b.id = pr.buyer_organization_id
           WHERE q.supplier_organization_id = $1 ORDER BY q.updated_at DESC LIMIT 6`, [id]),
  ]);
  res.json({ kpis, revenue_by_month: byMonth, top_customers: customers, rating, recent_quotations: recentQuotes });
}));

export default router;
