import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/db.js';

const dir = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  if (process.argv.includes('--reset')) {
    console.log('Dropping existing tables…');
    await pool.query(`DROP TABLE IF EXISTS audit_logs, notifications, supplier_evaluations, purchase_order_items, purchase_orders,
      quotation_items, quotations, request_invitations, purchase_request_items, purchase_requests, supplier_relationships,
      products, supplier_categories, product_categories, memberships, users, organizations CASCADE`);
    await pool.query('DROP SEQUENCE IF EXISTS pr_ref_seq, qt_ref_seq, po_ref_seq');
  }
  const sql = fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8');
  await pool.query(sql);
  console.log('Database schema is up to date.');
}

main().catch((err) => { console.error(err); process.exitCode = 1; }).finally(() => pool.end());
