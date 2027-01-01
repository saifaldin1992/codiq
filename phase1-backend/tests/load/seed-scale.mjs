/**
 * المرحلة 23 — a platform of N merchants for the load runs: each merchant one approved, listed
 * store in Baghdad with a delivery rate and P products (in stock, active, Arabic names drawn
 * from a small vocabulary so market search matches many rows, as real search does).
 *
 *   node --import tsx phase1-backend/tests/load/seed-scale.mjs --merchants 1000 --products 20
 *
 * Only on a database whose URL names itself a test (the suites' guard), and only rows of its
 * own: everything it writes has the slug or e-mail prefix `load-`. It grows the platform: a
 * rerun with a larger N adds only the merchants still missing (100 → 1,000 → 10,000 on one
 * database). Each merchant is on the latest growth plan, paid. Inserted in batches of 1,000
 * so a single statement never holds 10,000 row locks.
 */
import { Client } from "pg";

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? fallback : Number(process.argv[at + 1]);
};
const MERCHANTS = arg("merchants", 100);
const PRODUCTS = arg("products", 20);
const BATCH = 1000;

const { assertSafeTestDatabaseUrl } = await import("../helpers/test-database-guard.ts");
const url = assertSafeTestDatabaseUrl(process.env.CODIQ_LOAD_DATABASE_URL);
const sql = new Client({ connectionString: url });
await sql.connect();

const started = Date.now();
const have = (
  await sql.query(`SELECT count(*)::int AS n FROM merchants WHERE email LIKE 'load-%@codiq.test'`)
).rows[0].n;
for (let from = have; from < MERCHANTS; from += BATCH) {
  const to = Math.min(MERCHANTS, from + BATCH) - 1;
  await sql.query(
    `INSERT INTO merchants (email, password_hash, business_name, approval_status)
     SELECT 'load-' || i || '@codiq.test', 'x', 'تاجر ' || i, 'approved'
     FROM generate_series($1::int, $2::int) i`,
    [from, to]
  );
  await sql.query(
    `INSERT INTO stores (merchant_id, name, slug, default_subdomain, market_status,
                         market_status_at, market_listed_at, governorate_key)
     SELECT m.id, 'متجر ' || i, 'load-' || i, 'load-' || i, 'listed', now(), now(), 'Baghdad'
     FROM generate_series($1::int, $2::int) i
     JOIN merchants m ON m.email = 'load-' || i || '@codiq.test'`,
    [from, to]
  );
  await sql.query(
    `INSERT INTO merchant_subscriptions (merchant_id, plan_id, plan_version_id, status)
     SELECT m.id, v.plan_id, v.id, 'active'
     FROM generate_series($1::int, $2::int) i
     JOIN merchants m ON m.email = 'load-' || i || '@codiq.test'
     CROSS JOIN LATERAL (SELECT pv.id, pv.plan_id FROM plan_versions pv JOIN plans p
       ON p.id = pv.plan_id WHERE p.code = 'growth' ORDER BY pv.version DESC LIMIT 1) v`,
    [from, to]
  );
  await sql.query(
    `INSERT INTO delivery_rates (store_id, governorate, amount_iqd, is_enabled)
     SELECT s.id, 'Baghdad', 3000, true FROM stores s
     WHERE s.slug IN (SELECT 'load-' || i FROM generate_series($1::int, $2::int) i)`,
    [from, to]
  );
  await sql.query(
    `INSERT INTO products (store_id, sku, name, price_iqd, stock_quantity, is_active)
     SELECT s.id, 'LOAD-' || n || '-' || k,
            (ARRAY['عطر','قميص','ساعة','حقيبة','هاتف','سماعة','كتاب','حذاء','عباءة','شاحن'])[1 + (k % 10)]
              || ' ' || (ARRAY['فاخر','رجالي','نسائي','أطفال','أصلي'])[1 + ((n + k) % 5)] || ' ' || k,
            5000 + ((n * 37 + k * 11) % 95) * 1000, 1000000, true
     FROM generate_series($1::int, $2::int) n
     JOIN stores s ON s.slug = 'load-' || n
     CROSS JOIN generate_series(1, $3::int) k`,
    [from, to, PRODUCTS]
  );
  // The market shows a product with a picture (ق-542); the picture itself is never opened here.
  await sql.query(
    `INSERT INTO product_images (store_id, product_id, object_key, content_type, byte_size)
     SELECT p.store_id, p.id, 'load/' || p.id || '.webp', 'image/webp', 10
       FROM products p JOIN stores s ON s.id = p.store_id
      WHERE s.slug IN (SELECT 'load-' || i FROM generate_series($1::int, $2::int) i)`,
    [from, to]
  );
  process.stdout.write(`\rmerchants ${to + 1}/${MERCHANTS}`);
}
await sql.query(
  "ANALYZE merchants, stores, products, product_images, product_variants, delivery_rates"
);
const counts = (
  await sql.query(
    `SELECT (SELECT count(*) FROM merchants)::int AS merchants, (SELECT count(*) FROM stores)::int
       AS stores, (SELECT count(*) FROM products)::int AS products,
       (SELECT count(*) FROM product_variants)::int AS variants`
  )
).rows[0];
console.log(
  `\n${JSON.stringify({ seeded: { MERCHANTS, PRODUCTS }, counts, ms: Date.now() - started })}`
);
await sql.end();
