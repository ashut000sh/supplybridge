/**
 * Demo data for SupplyBridge. All organisations, people and figures are fictional.
 * Every demo account uses the password: Password@123
 */
import bcrypt from 'bcryptjs';
import { pool } from '../src/db.js';
import { weightedScore, priceScore, deliveryScoreFromDates } from '../src/services/scoring.js';

const PASSWORD = 'Password@123';
const q = async (text, params) => (await pool.query(text, params)).rows;
const one = async (text, params) => (await q(text, params))[0];
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function main() {
  const existing = await one('SELECT count(*)::int AS n FROM organizations');
  if (existing.n > 0 && !process.argv.includes('--force')) {
    console.log('Database already has data. Run "npm run db:setup" to reset and reseed.');
    return;
  }
  const hash = await bcrypt.hash(PASSWORD, 10);

  /* ---------- Categories ---------- */
  const categoryNames = [
    ['Groceries & FMCG', 'Rice, flour, oil, pulses, packaged foods'],
    ['Food Ingredients', 'Bakery and kitchen ingredients'],
    ['Cleaning & Hygiene', 'Detergents, sanitisers, tissue'],
    ['Packaging', 'Cartons, bags, labels, containers'],
    ['Construction & Hardware', 'Cement, steel, tools, fittings'],
    ['Office Supplies', 'Stationery, printer supplies'],
    ['Electronics & IT', 'Computers, POS devices, networking'],
    ['Beverages', 'Tea, coffee, soft drinks, water'],
  ];
  const cat = {};
  for (const [name, description] of categoryNames) {
    cat[name] = (await one('INSERT INTO product_categories (name, description) VALUES ($1, $2) RETURNING id', [name, description])).id;
  }

  /* ---------- Organisations & users ---------- */
  async function org(name, type, city, industry, description, phone) {
    return (await one(
      `INSERT INTO organizations (name, org_type, city, address, industry, description, phone, email, pan_number, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now() - interval '200 days') RETURNING id`,
      [name, type, city, `${city}, Nepal`, industry, description, phone,
        `info@${name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 14)}.test`, String(600000000 + Math.floor(Math.random() * 9999999))])).id;
  }
  async function user(fullName, email, admin = false) {
    return (await one('INSERT INTO users (full_name, email, password_hash, is_platform_admin) VALUES ($1, $2, $3, $4) RETURNING id',
      [fullName, email, hash, admin])).id;
  }
  const member = (orgId, userId, role) => q('INSERT INTO memberships (organization_id, user_id, role) VALUES ($1, $2, $3)', [orgId, userId, role]);

  const admin = await user('Platform Administrator', 'admin@supplybridge.test', true);

  const mart = await org('Himalayan Mart Pvt. Ltd.', 'buyer', 'Kathmandu', 'Retail supermarket',
    'Neighbourhood supermarket chain with three outlets in Kathmandu Valley.', '01-4412345');
  const cafe = await org('Everest Café & Bakery', 'buyer', 'Pokhara', 'Hospitality',
    'Lakeside café and bakery serving tourists and locals.', '061-465432');
  const annapurna = await org('Annapurna Traders', 'supplier', 'Pokhara', 'FMCG distribution',
    'Wholesale distributor of rice, pulses, oil and packaged foods across Gandaki Province.', '061-520111');
  const ktmWholesale = await org('Kathmandu Wholesale Suppliers', 'supplier', 'Kathmandu', 'Wholesale trading',
    'Low-cost bulk groceries and cleaning products for retailers.', '01-4256789');
  const bagmati = await org('Bagmati Packaging Industries', 'supplier', 'Lalitpur', 'Packaging manufacturing',
    'Corrugated cartons, paper bags and food-grade containers.', '01-5523344');
  const lumbini = await org('Lumbini Agro Foods', 'both', 'Butwal', 'Agro processing',
    'Processes flour, pulses and spices; also buys packaging for its own products.', '071-545566');
  const ganesh = await org('Shree Ganesh Hardware', 'supplier', 'Bhaktapur', 'Hardware & construction',
    'Hardware, fittings and construction materials for businesses.', '01-6612233');

  const sita = await user('Sita Sharma', 'owner@himalayanmart.test');
  const ramesh = await user('Ramesh Thapa', 'officer@himalayanmart.test');
  const pema = await user('Pema Gurung', 'owner@everestcafe.test');
  const bikash = await user('Bikash Adhikari', 'sales@annapurnatraders.test');
  const anil = await user('Anil Shrestha', 'sales@ktmwholesale.test');
  const maya = await user('Maya Maharjan', 'sales@bagmatipack.test');
  const hari = await user('Hari Bhandari', 'owner@lumbiniagro.test');
  const kiran = await user('Kiran Prajapati', 'sales@ganeshhardware.test');
  await member(mart, sita, 'owner'); await member(mart, ramesh, 'procurement_officer');
  await member(cafe, pema, 'owner');
  await member(annapurna, bikash, 'owner'); await member(ktmWholesale, anil, 'owner');
  await member(bagmati, maya, 'owner'); await member(lumbini, hari, 'owner'); await member(ganesh, kiran, 'owner');

  const supplierCats = [
    [annapurna, ['Groceries & FMCG', 'Food Ingredients', 'Beverages']],
    [ktmWholesale, ['Groceries & FMCG', 'Cleaning & Hygiene', 'Office Supplies']],
    [bagmati, ['Packaging']],
    [lumbini, ['Food Ingredients', 'Groceries & FMCG']],
    [ganesh, ['Construction & Hardware']],
  ];
  for (const [o, names] of supplierCats) for (const n of names) {
    await q('INSERT INTO supplier_categories VALUES ($1, $2)', [o, cat[n]]);
  }

  /* ---------- Catalogues ---------- */
  const products = [
    [annapurna, 'Groceries & FMCG', 'Basmati Rice (25 kg bag)', 'bag', 3150], [annapurna, 'Groceries & FMCG', 'Sunflower Oil (15 L jar)', 'jar', 3550],
    [annapurna, 'Groceries & FMCG', 'Red Lentils / Masoor Dal (30 kg)', 'sack', 4200], [annapurna, 'Beverages', 'CTC Tea (1 kg)', 'kg', 520],
    [ktmWholesale, 'Groceries & FMCG', 'Basmati Rice (25 kg bag)', 'bag', 2950], [ktmWholesale, 'Cleaning & Hygiene', 'Floor Cleaner (5 L)', 'can', 780],
    [ktmWholesale, 'Cleaning & Hygiene', 'Liquid Hand Wash (5 L)', 'can', 950], [ktmWholesale, 'Office Supplies', 'A4 Paper (500 sheets)', 'ream', 640],
    [bagmati, 'Packaging', 'Corrugated Carton 5-ply', 'pcs', 48], [bagmati, 'Packaging', 'Kraft Paper Bag (medium)', 'pcs', 9],
    [bagmati, 'Packaging', 'Food Container 750 ml', 'pcs', 14],
    [lumbini, 'Food Ingredients', 'Whole Wheat Atta (25 kg)', 'bag', 1850], [lumbini, 'Food Ingredients', 'Maida Flour (50 kg)', 'sack', 3900],
    [lumbini, 'Groceries & FMCG', 'Basmati Rice (25 kg bag)', 'bag', 3250],
    [ganesh, 'Construction & Hardware', 'Steel Shelving Rack', 'pcs', 8500], [ganesh, 'Construction & Hardware', 'LED Tube Light 20W', 'pcs', 450],
  ];
  for (const [o, c, name, unit, price] of products) {
    await q('INSERT INTO products (organization_id, category_id, name, unit, reference_price) VALUES ($1, $2, $3, $4, $5)', [o, cat[c], name, unit, price]);
  }

  /* ---------- Relationships ---------- */
  const rel = (b, s, status = 'active') => q(
    `INSERT INTO supplier_relationships (buyer_organization_id, supplier_organization_id, status, created_at, updated_at)
     VALUES ($1, $2, $3, now() - interval '190 days', now() - interval '185 days')`, [b, s, status]);
  await rel(mart, annapurna); await rel(mart, ktmWholesale); await rel(mart, bagmati); await rel(mart, lumbini);
  await rel(mart, ganesh, 'pending');
  await rel(cafe, annapurna); await rel(cafe, lumbini); await rel(cafe, bagmati);
  await rel(lumbini, bagmati);

  const names = { [annapurna]: 'Annapurna Traders', [ktmWholesale]: 'Kathmandu Wholesale Suppliers', [bagmati]: 'Bagmati Packaging Industries', [lumbini]: 'Lumbini Agro Foods' };

  /* ---------- Historical deals (completed orders with evaluations) ---------- */
  async function deal({ buyer, createdBy, title, category, items, bids, winner, daysBack, quality, lateDays = 0, status = 'completed', comment }) {
    const created = daysAgo(daysBack + 6);
    const r = await one(
      `INSERT INTO purchase_requests (buyer_organization_id, created_by, category_id, title, deadline, needed_by, status, published_at, created_at, delivery_location)
       VALUES ($1, $2, $3, $4, $5::date + time '17:00', $6, 'awarded', $7::date, $7::date, 'Main warehouse') RETURNING id, reference`,
      [buyer, createdBy, cat[category], title, addDays(created, 4), addDays(created, 14), created]);
    const itemRows = [];
    for (const [i, it] of items.entries()) {
      itemRows.push(await one(
        `INSERT INTO purchase_request_items (request_id, product_name, quantity, unit, position, specifications) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [r.id, it.name, it.qty, it.unit, i, it.spec || null]));
    }
    const totals = {};
    const quoteIds = {};
    for (const [sid, bid] of Object.entries(bids)) {
      await q('INSERT INTO request_invitations (request_id, supplier_organization_id, invited_at, viewed_at) VALUES ($1, $2, $3, $3)', [r.id, sid, created]);
      const total = items.reduce((s, it, i) => s + it.qty * bid.prices[i], 0);
      totals[sid] = total;
      const qt = await one(
        `INSERT INTO quotations (request_id, supplier_organization_id, status, delivery_days, valid_until, payment_terms, total_amount, submitted_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 'Payment within 30 days', $6, $7::date + time '11:00', $7::date + time '11:00') RETURNING id`,
        [r.id, sid, sid === winner ? 'accepted' : 'rejected', bid.days, addDays(created, 30), total, addDays(created, 2)]);
      quoteIds[sid] = qt.id;
      for (const [i, it] of itemRows.entries()) {
        await q('INSERT INTO quotation_items (quotation_id, request_item_id, unit_price, quantity) VALUES ($1, $2, $3, $4)', [qt.id, it.id, bid.prices[i], it.quantity]);
      }
    }
    const orderDate = addDays(created, 5);
    const expected = addDays(orderDate, bids[winner].days);
    const received = ['received', 'completed'].includes(status) ? addDays(expected, lateDays) : null;
    const pScore = priceScore(totals[winner], Math.min(...Object.values(totals)));
    const po = await one(
      `INSERT INTO purchase_orders (buyer_organization_id, supplier_organization_id, request_id, quotation_id, created_by, approved_by, status,
              order_date, expected_delivery_date, approved_at, dispatched_at, received_date, total_amount, price_score, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $8::date + time '15:00', $10, $11, $12, $13, $8::date + time '10:00') RETURNING id, reference`,
      [buyer, winner, r.id, quoteIds[winner], createdBy, createdBy, status, orderDate, expected,
        ['dispatched', 'received', 'completed'].includes(status) ? `${addDays(orderDate, 1)} 09:00` : null, received, totals[winner], pScore]);
    for (const [i, it] of itemRows.entries()) {
      await q(`INSERT INTO purchase_order_items (order_id, request_item_id, product_description, quantity, unit, unit_price, received_quantity)
               VALUES ($1, $2, $3, $4, $5, $6, $7)`, [po.id, it.id, it.product_name, it.quantity, it.unit, bids[winner].prices[i], received ? it.quantity : null]);
    }
    if (status === 'completed') {
      const dScore = deliveryScoreFromDates(expected, received);
      const total = weightedScore({ price: pScore, quality, delivery: dScore });
      await q(`INSERT INTO supplier_evaluations (buyer_organization_id, supplier_organization_id, order_id, evaluated_by, price_score,
                 quality_score, delivery_score, total_score, comments, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::date + time '16:00')`,
      [buyer, winner, po.id, createdBy, pScore, quality, dScore, total, comment || null, received]);
    }
    return po;
  }

  const rice = (qty) => ({ name: 'Basmati Rice (25 kg bag)', qty, unit: 'bag', spec: 'Long grain, 2025 harvest' });
  const oil = (qty) => ({ name: 'Sunflower Oil (15 L jar)', qty, unit: 'jar', spec: 'Refined, sealed jars' });
  const dal = (qty) => ({ name: 'Red Lentils / Masoor Dal (30 kg)', qty, unit: 'sack' });
  const cleaner = (qty) => ({ name: 'Floor Cleaner (5 L)', qty, unit: 'can' });
  const carton = (qty) => ({ name: 'Corrugated Carton 5-ply', qty, unit: 'pcs', spec: '18 x 12 x 12 inch' });

  // Himalayan Mart – six months of grocery buying.
  await deal({ buyer: mart, createdBy: ramesh, title: 'Rice and oil restock – July', category: 'Groceries & FMCG', items: [rice(80), oil(40)],
    bids: { [annapurna]: { prices: [3050, 3480], days: 4 }, [ktmWholesale]: { prices: [2900, 3400], days: 6 }, [lumbini]: { prices: [3150, 3600], days: 5 } },
    winner: ktmWholesale, daysBack: 150, quality: 74, lateDays: 3, comment: 'Cheapest, but 6 bags had torn packaging and delivery was 3 days late.' });
  await deal({ buyer: mart, createdBy: ramesh, title: 'Pulses and oil – August', category: 'Groceries & FMCG', items: [dal(30), oil(35)],
    bids: { [annapurna]: { prices: [4150, 3500], days: 3 }, [ktmWholesale]: { prices: [4050, 3420], days: 7 } },
    winner: annapurna, daysBack: 120, quality: 91, comment: 'Excellent quality, delivered on time.' });
  await deal({ buyer: mart, createdBy: sita, title: 'Festival packaging cartons', category: 'Packaging', items: [carton(2000)],
    bids: { [bagmati]: { prices: [46], days: 5 }, [lumbini]: { prices: [52], days: 8 } },
    winner: bagmati, daysBack: 100, quality: 88 });
  await deal({ buyer: mart, createdBy: ramesh, title: 'Dashain rice stock', category: 'Groceries & FMCG', items: [rice(150)],
    bids: { [annapurna]: { prices: [3120], days: 4 }, [ktmWholesale]: { prices: [2980], days: 5 }, [lumbini]: { prices: [3200], days: 4 } },
    winner: annapurna, daysBack: 75, quality: 92, comment: 'Reliable during festival rush.' });
  await deal({ buyer: mart, createdBy: ramesh, title: 'Cleaning supplies – Kartik', category: 'Cleaning & Hygiene', items: [cleaner(60)],
    bids: { [ktmWholesale]: { prices: [760], days: 3 } },
    winner: ktmWholesale, daysBack: 55, quality: 79, lateDays: 1 });
  await deal({ buyer: mart, createdBy: ramesh, title: 'Rice and oil restock – November', category: 'Groceries & FMCG', items: [rice(100), oil(50)],
    bids: { [annapurna]: { prices: [3180, 3560], days: 4 }, [ktmWholesale]: { prices: [3010, 3460], days: 6 }, [lumbini]: { prices: [3240, 3590], days: 4 } },
    winner: lumbini, daysBack: 30, quality: 94, comment: 'Premium grain quality, very well packed.' });
  await deal({ buyer: mart, createdBy: ramesh, title: 'Packaging bags for outlets', category: 'Packaging', items: [{ name: 'Kraft Paper Bag (medium)', qty: 5000, unit: 'pcs' }],
    bids: { [bagmati]: { prices: [8.5], days: 4 } }, winner: bagmati, daysBack: 18, quality: 86 });

  // In-flight orders for the demo workflow.
  await deal({ buyer: mart, createdBy: ramesh, title: 'Lentils top-up', category: 'Groceries & FMCG', items: [dal(25)],
    bids: { [ktmWholesale]: { prices: [4080], days: 5 }, [annapurna]: { prices: [4190], days: 3 } },
    winner: ktmWholesale, daysBack: 6, quality: 0, status: 'dispatched' });
  await deal({ buyer: mart, createdBy: ramesh, title: 'Tea for staff canteen', category: 'Beverages', items: [{ name: 'CTC Tea (1 kg)', qty: 40, unit: 'kg' }],
    bids: { [annapurna]: { prices: [505], days: 3 } }, winner: annapurna, daysBack: 3, quality: 0, status: 'approved' });
  const pending = await deal({ buyer: mart, createdBy: ramesh, title: 'Food containers for deli counter', category: 'Packaging',
    items: [{ name: 'Food Container 750 ml', qty: 3000, unit: 'pcs' }],
    bids: { [bagmati]: { prices: [13.5], days: 6 }, [lumbini]: { prices: [15], days: 9 } }, winner: bagmati, daysBack: 1, quality: 0, status: 'pending_approval' });
  await q(`UPDATE purchase_orders SET approved_by = NULL, approved_at = NULL WHERE id = $1`, [pending.id]);

  // Everest Café history (gives suppliers a platform-wide reputation).
  await deal({ buyer: cafe, createdBy: pema, title: 'Bakery flour – September', category: 'Food Ingredients',
    items: [{ name: 'Maida Flour (50 kg)', qty: 20, unit: 'sack' }],
    bids: { [lumbini]: { prices: [3850], days: 4 }, [annapurna]: { prices: [3950], days: 3 } }, winner: lumbini, daysBack: 90, quality: 90 });
  await deal({ buyer: cafe, createdBy: pema, title: 'Rice for kitchen', category: 'Groceries & FMCG', items: [rice(20)],
    bids: { [annapurna]: { prices: [3100], days: 2 } }, winner: annapurna, daysBack: 40, quality: 89 });
  await deal({ buyer: lumbini, createdBy: hari, title: 'Atta packaging cartons', category: 'Packaging', items: [carton(1500)],
    bids: { [bagmati]: { prices: [47], days: 5 } }, winner: bagmati, daysBack: 60, quality: 84, lateDays: 2 });

  /* ---------- Open requests for the live demo ---------- */
  // 1. A request with three quotations, ready for comparison and award.
  const deadline = `${daysAgo(-5)} 17:00+05:45`;
  const open = await one(
    `INSERT INTO purchase_requests (buyer_organization_id, created_by, category_id, title, description, deadline, needed_by, status, published_at, delivery_location)
     VALUES ($1, $2, $3, 'Monthly rice, oil and lentil restock – December', 'Monthly restock for all three outlets. Deliver to the Baneshwor warehouse between 8am and 5pm.',
             $4, $5, 'open', now() - interval '2 days', 'Baneshwor warehouse, Kathmandu') RETURNING id`,
    [mart, ramesh, cat['Groceries & FMCG'], deadline, daysAgo(-14)]);
  const openItems = [];
  for (const [i, it] of [rice(100), oil(40), dal(20)].entries()) {
    openItems.push(await one('INSERT INTO purchase_request_items (request_id, product_name, specifications, quantity, unit, position) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, quantity',
      [open.id, it.name, it.spec || null, it.qty, it.unit, i]));
  }
  const openBids = [
    [annapurna, [3100, 3520, 4150], 3, 'Payment within 30 days', 'Free delivery inside Kathmandu Valley.'],
    [ktmWholesale, [2920, 3390, 4020], 7, 'Cash on delivery', 'Bulk price; delivery in one week.'],
    [lumbini, [3180, 3580, 4250], 4, 'Payment within 15 days', 'Premium sortex-cleaned grain.'],
  ];
  for (const [sid, prices, days, terms, notes] of openBids) {
    await q('INSERT INTO request_invitations (request_id, supplier_organization_id, viewed_at) VALUES ($1, $2, now() - interval \'1 day\')', [open.id, sid]);
    const total = openItems.reduce((s, it, i) => s + Number(it.quantity) * prices[i], 0);
    const qt = await one(
      `INSERT INTO quotations (request_id, supplier_organization_id, delivery_days, valid_until, payment_terms, notes, total_amount, submitted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now() - interval '1 day') RETURNING id`, [open.id, sid, days, daysAgo(-30), terms, notes, total]);
    for (const [i, it] of openItems.entries()) {
      await q('INSERT INTO quotation_items (quotation_id, request_item_id, unit_price, quantity) VALUES ($1, $2, $3, $4)', [qt.id, it.id, prices[i], it.quantity]);
    }
  }

  // 2. An open request awaiting quotations (log in as Annapurna Traders to quote).
  const open2 = await one(
    `INSERT INTO purchase_requests (buyer_organization_id, created_by, category_id, title, description, deadline, needed_by, status, published_at, delivery_location)
     VALUES ($1, $2, $3, 'Cleaning and hygiene supplies – Q1', 'Quarterly supply for three outlets.', $4, $5, 'open', now() - interval '3 hours', 'Baneshwor warehouse, Kathmandu')
     RETURNING id`, [mart, ramesh, cat['Cleaning & Hygiene'], `${daysAgo(-7)} 17:00+05:45`, daysAgo(-20)]);
  for (const [i, it] of [cleaner(80), { name: 'Liquid Hand Wash (5 L)', qty: 40, unit: 'can' }].entries()) {
    await q('INSERT INTO purchase_request_items (request_id, product_name, quantity, unit, position) VALUES ($1, $2, $3, $4, $5)', [open2.id, it.name, it.qty, it.unit, i]);
  }
  for (const sid of [annapurna, ktmWholesale]) await q('INSERT INTO request_invitations (request_id, supplier_organization_id) VALUES ($1, $2)', [open2.id, sid]);

  // 3. A draft.
  const draft = await one(
    `INSERT INTO purchase_requests (buyer_organization_id, created_by, category_id, title, deadline, status)
     VALUES ($1, $2, $3, 'Shelving racks for new outlet', $4, 'draft') RETURNING id`,
    [mart, sita, cat['Construction & Hardware'], `${daysAgo(-10)} 17:00+05:45`]);
  await q(`INSERT INTO purchase_request_items (request_id, product_name, quantity, unit, specifications) VALUES ($1, 'Steel Shelving Rack', 12, 'pcs', '5 shelves, 180 cm')`, [draft.id]);

  /* ---------- Notifications & audit ---------- */
  const notify = (userId, orgId, type, title, message, link, read = false) => q(
    `INSERT INTO notifications (user_id, organization_id, notification_type, title, message, link, is_read, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now() - (random() * interval '20 hours'))`, [userId, orgId, type, title, message, link, read]);
  for (const u of [sita, ramesh]) {
    await notify(u, mart, 'quotation', 'New quotation received', 'Annapurna Traders submitted a quotation for "Monthly rice, oil and lentil restock – December".', `/requests/${open.id}`);
    await notify(u, mart, 'quotation', 'New quotation received', 'Kathmandu Wholesale Suppliers submitted a quotation for "Monthly rice, oil and lentil restock – December".', `/requests/${open.id}`);
    await notify(u, mart, 'order', 'Order dispatched', 'Kathmandu Wholesale Suppliers dispatched your lentils order.', '/orders', true);
  }
  await notify(sita, mart, 'order', 'Purchase order awaiting approval', 'Food containers order for Bagmati Packaging Industries needs owner approval.', `/orders/${pending.id}`);
  await notify(bikash, annapurna, 'request', 'New request for quotation', 'Himalayan Mart Pvt. Ltd. invited you to quote on "Cleaning and hygiene supplies – Q1".', `/inbox/${open2.id}`);
  await notify(bikash, annapurna, 'order', 'New purchase order', 'Himalayan Mart Pvt. Ltd. issued a purchase order for "Tea for staff canteen".', '/orders');
  await notify(kiran, ganesh, 'relationship', 'New connection request', 'Himalayan Mart Pvt. Ltd. wants to add you as a supplier.', '/network');
  await q(`INSERT INTO audit_logs (organization_id, user_id, action, record_type, record_id, created_at)
           SELECT buyer_organization_id, created_by, 'request.published', 'purchase_request', id::text, coalesce(published_at, created_at)
             FROM purchase_requests WHERE status <> 'draft'`);
  await q(`INSERT INTO audit_logs (organization_id, user_id, action, record_type, record_id, details, created_at)
           SELECT po.buyer_organization_id, po.created_by, 'request.awarded', 'purchase_order', po.id::text,
                  json_build_object('order', po.reference, 'supplier', s.name), po.created_at
             FROM purchase_orders po JOIN organizations s ON s.id = po.supplier_organization_id`);
  await q(`INSERT INTO audit_logs (organization_id, user_id, action, record_type, record_id, details, created_at)
           SELECT e.buyer_organization_id, e.evaluated_by, 'supplier.evaluated', 'supplier_evaluation', e.id::text,
                  json_build_object('supplier', s.name, 'total', e.total_score), e.created_at
             FROM supplier_evaluations e JOIN organizations s ON s.id = e.supplier_organization_id`);
  void admin; void names;

  console.log('\nSeed complete. Demo accounts (password: Password@123):');
  console.table([
    { role: 'Buyer – owner', email: 'owner@himalayanmart.test' },
    { role: 'Buyer – procurement officer', email: 'officer@himalayanmart.test' },
    { role: 'Buyer – café owner', email: 'owner@everestcafe.test' },
    { role: 'Supplier', email: 'sales@annapurnatraders.test' },
    { role: 'Supplier', email: 'sales@ktmwholesale.test' },
    { role: 'Supplier', email: 'sales@bagmatipack.test' },
    { role: 'Buyer + supplier', email: 'owner@lumbiniagro.test' },
    { role: 'Supplier (pending connection)', email: 'sales@ganeshhardware.test' },
    { role: 'Platform admin', email: 'admin@supplybridge.test' },
  ]);
}

main().catch((err) => { console.error(err); process.exitCode = 1; }).finally(() => pool.end());
