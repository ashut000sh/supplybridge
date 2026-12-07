import { Router } from 'express';
import { one, many, query } from '../db.js';
import { requireSupplier } from '../middleware/auth.js';
import { asyncHandler, notFound } from '../utils/errors.js';
import { num, requireUuid, str } from '../utils/validate.js';

const router = Router();

router.get('/categories', asyncHandler(async (_req, res) => {
  res.json({ categories: await many('SELECT id, name, description FROM product_categories ORDER BY name') });
}));

router.get('/products', requireSupplier, asyncHandler(async (req, res) => {
  const products = await many(
    `SELECT p.*, c.name AS category FROM products p LEFT JOIN product_categories c ON c.id = p.category_id
      WHERE p.organization_id = $1 ORDER BY p.created_at DESC`, [req.org.id]);
  res.json({ products });
}));

function productInput(b = {}) {
  return [
    str(b.name, 'Product name', { required: true, max: 160 }),
    str(b.description, 'Description', { max: 1000 }),
    str(b.unit, 'Unit', { required: true, max: 30 }),
    num(b.reference_price, 'Reference price', { min: 0, max: 1e10 }),
    b.category_id ? num(b.category_id, 'Category', { integer: true, min: 1 }) : null,
    b.is_active === undefined ? true : Boolean(b.is_active),
  ];
}

router.post('/products', requireSupplier, asyncHandler(async (req, res) => {
  const product = await one(
    `INSERT INTO products (name, description, unit, reference_price, category_id, is_active, organization_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`, [...productInput(req.body), req.org.id]);
  res.status(201).json({ product });
}));

router.put('/products/:id', requireSupplier, asyncHandler(async (req, res) => {
  const id = requireUuid(req.params.id);
  const product = await one(
    `UPDATE products SET name = $1, description = $2, unit = $3, reference_price = $4, category_id = $5, is_active = $6
      WHERE id = $8 AND organization_id = $7 RETURNING *`, [...productInput(req.body), req.org.id, id]);
  if (!product) throw notFound('Product not found');
  res.json({ product });
}));

router.delete('/products/:id', requireSupplier, asyncHandler(async (req, res) => {
  const id = requireUuid(req.params.id);
  const { rowCount } = await query('DELETE FROM products WHERE id = $1 AND organization_id = $2', [id, req.org.id]);
  if (!rowCount) throw notFound('Product not found');
  res.json({ ok: true });
}));

export default router;
