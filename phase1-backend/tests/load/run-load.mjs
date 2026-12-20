/**
 * المرحلة 23 — a small load runner with no dependency: W workers loop for D seconds against a
 * running server, each request from a fresh address (CF-Connecting-IP; start the server with
 * CODIQ_TRUSTED_EDGE=cloudflare) so the per-address limits measure the platform, not the tool.
 *
 *   node phase1-backend/tests/load/run-load.mjs --base http://127.0.0.1:4100 \
 *     --scenario products --concurrency 50 --duration 20
 *
 * Targets come from the seeded load database (seed-scale.mjs): a random sample of its `load-`
 * stores and their products, so each request hits a different store as real traffic does —
 * one hot store would measure a cache, not the platform. Prints one JSON line per scenario.
 */
import { Client } from "pg";
import { guestPurchase } from "../helpers/guest-purchase.mjs";

const opt = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? fallback : process.argv[at + 1];
};
const BASE = opt("base", "http://127.0.0.1:4100");
const SCENARIOS = opt("scenario", "config,products,product,home,search,stores").split(",");
const CONCURRENCY = Number(opt("concurrency", 50));
const DURATION_S = Number(opt("duration", 20));

const { assertSafeTestDatabaseUrl } = await import("../helpers/test-database-guard.ts");
const sql = new Client({
  connectionString: assertSafeTestDatabaseUrl(process.env.CODIQ_LOAD_DATABASE_URL),
});
await sql.connect();
const targets = (
  await sql.query(
    `SELECT s.slug, p.id AS "productId" FROM stores s
     JOIN LATERAL (SELECT id FROM products WHERE store_id = s.id ORDER BY random() LIMIT 1) p
       ON true
     WHERE s.slug LIKE 'load-%' ORDER BY random() LIMIT 2000`
  )
).rows;
await sql.end();
if (targets.length === 0) throw new Error("no load- stores: run seed-scale.mjs first");

const pick = () => targets[Math.floor(Math.random() * targets.length)];
let addressSeq = 0;
const address = () => {
  const n = addressSeq++;
  return `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;
};
const WORDS = ["عطر", "قميص", "ساعة", "حقيبة", "هاتف"];

/** Each read scenario: the path of one request. */
const reads = {
  config: () => `/api/store/${pick().slug}/public-config`,
  products: () => `/api/store/${pick().slug}/products?limit=24`,
  product: () => {
    const t = pick();
    return `/api/store/${t.slug}/products/${t.productId}`;
  },
  // Never cached at the edge: every open is a view the merchant's «الأكثر زيارة» counts.
  marketProduct: () => `/api/market/products/${pick().productId}`,
  home: () => "/api/market/home",
  search: () =>
    `/api/market/products?q=${encodeURIComponent(WORDS[addressSeq % WORDS.length])}&limit=24`,
  stores: () => "/api/market/stores?limit=24",
};

async function readOnce(scenario) {
  const response = await fetch(`${BASE}${reads[scenario]()}`, {
    headers: { "cf-connecting-ip": address() },
  });
  await response.arrayBuffer();
  return response.status;
}

/** A stranger's whole purchase: one product in a cart, then ordered as a guest. */
async function checkoutOnce(n) {
  const { slug, productId } = pick();
  const key = `load-${Date.now()}-${n}-${Math.random()}`;
  const ip = address();
  return (await guestPurchase({ base: BASE, prefix: "/api", ip, slug, productId, n, key })).status;
}

const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

async function run(scenario) {
  const once = scenario === "checkout" ? checkoutOnce : () => readOnce(scenario);
  const latencies = [];
  const statuses = {};
  const deadline = Date.now() + DURATION_S * 1000;
  let seq = 0;
  const worker = async () => {
    while (Date.now() < deadline) {
      const started = performance.now();
      let status;
      try {
        status = await once(seq++);
      } catch (error) {
        status = `error:${error.cause?.code ?? error.message}`;
      }
      latencies.push(performance.now() - started);
      statuses[status] = (statuses[status] ?? 0) + 1;
    }
  };
  const started = Date.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const seconds = (Date.now() - started) / 1000;
  latencies.sort((a, b) => a - b);
  const ok = Object.entries(statuses)
    .filter(([status]) => /^2\d\d$/.test(status))
    .reduce((sum, [, count]) => sum + count, 0);
  return {
    scenario,
    concurrency: CONCURRENCY,
    requests: latencies.length,
    rps: Math.round(latencies.length / seconds),
    p50: Math.round(quantile(latencies, 0.5)),
    p95: Math.round(quantile(latencies, 0.95)),
    p99: Math.round(quantile(latencies, 0.99)),
    ok,
    statuses,
  };
}

for (const scenario of SCENARIOS) {
  if (scenario !== "checkout" && !reads[scenario]) throw new Error(`unknown scenario ${scenario}`);
  console.log(JSON.stringify(await run(scenario)));
}
