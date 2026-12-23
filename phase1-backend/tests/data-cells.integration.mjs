/**
 * ق-254 / ADR-007 phase A — where each store's data lives, kept by the control plane.
 *
 *   1. THE DATABASE PLACES EVERY STORE. A store created by any path is placed in the one shared
 *      cell by a trigger; no code can forget.
 *   2. THE REGISTRY REFUSES WHAT WOULD BREAK ROUTING: a second shared cell, a dedicated cell with
 *      no connection setting, a setting name that is not CODIQ_CELL_<NAME>_URL, an unknown state,
 *      and deleting a cell that still serves a store.
 *   3. THE ROUTER ANSWERS FROM THE ROW, NOT FROM AN ASSUMPTION: a shared store gets the platform's
 *      client; a store placed in a dedicated cell gets that cell's client; a cell whose setting is
 *      missing is 503 — NEVER a silent fall back to the shared database; a read-only store reads
 *      and refuses writes.
 *   4. THE OWNER SEES IT, AND ONLY THE OWNER'S AUDIENCE: the cells with their store counts, each
 *      store's placement on his store list, the NAME of a cell's setting and never its value; a merchant and a
 *      signed-out caller are refused.
 *   5. THE OWNER'S TWO ANSWERS (ق-255): a store placed in a dedicated cell leaves Codiq market and
 *      cannot be listed there; a separated merchant's new store is born in his cell, and his stores
 *      are never split across environments.
 */
import assert from "node:assert/strict";
import pg from "pg";
import { registerMerchantDirect } from "./helpers/register-merchant.js";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION = "true";
const testId = `cells-${Date.now()}`;
const suffix = String(Date.now()).slice(-8);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const testUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);

const { createApp } = await import("../src/http/app.ts");
const { prisma } = await import("../src/db/prisma.ts");
const { dbForStore, dbForStoreWrite, forgetPlacement, placementOf } = await import(
  "../src/db/tenant-router.ts"
);
await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
/** One JSON call as a browser would make it, the owner's or the merchant's bearer attached. */
const request = (path, { method = "GET", body, token } = {}) =>
  fetch(`${base}${path}`, {
    method,
    headers: Object.assign(
      { "content-type": "application/json", origin: base },
      token && { authorization: `Bearer ${token}` }
    ),
    body: body && JSON.stringify(body),
  }).then(async (answer) => ({
    status: answer.status,
    payload: await answer.json().catch(() => null),
  }));
const refusedBy = async (promise, code) =>
  assert.rejects(promise, (error) => error.status === 503 && error.code === code, code);
const dbRefuses = (sql, label) =>
  assert.rejects(prisma.$executeRawUnsafe(sql), undefined, `the database refuses: ${label}`);

const cellCode = `dedicated-${suffix}`;
const SETTING = `CODIQ_CELL_T${suffix}_URL`;
const summary = {};
const merchantIds = [];
let store;
try {
  // ── 1. the database places every store ─────────────────────────────────
  const merchant = await registerMerchantDirect({
    ownerName: "تاجر البيئات",
    businessName: "متجر البيئات",
    phone: `+96475${suffix}`,
    email: `${testId}.merchant@codiq.test`,
    password: "DataCellsMerchant!2026",
  });
  assert.equal(merchant.status, 201, JSON.stringify(merchant.payload));
  store = await prisma.store.create({
    data: {
      merchantId: merchant.payload.account.id,
      name: `متجر ${testId}`,
      slug: testId,
      defaultSubdomain: testId,
    },
  });
  const placed = await prisma.storePlacement.findUnique({
    where: { storeId: store.id },
    include: { cell: true },
  });
  assert.equal(placed?.cell.kind, "shared", "a new store is placed in the shared cell by itself");
  assert.equal(placed.state, "serving");
  const unplaced = await prisma.$queryRawUnsafe(
    "SELECT count(*)::int AS n FROM stores s LEFT JOIN store_placements p ON p.store_id = s.id WHERE p.store_id IS NULL"
  );
  assert.equal(unplaced[0].n, 0, "no store anywhere is without a placement");
  summary.placedByDatabase = true;

  // ── 2. the registry refuses what would break routing ───────────────────
  await dbRefuses(
    "INSERT INTO data_cells (code, kind) VALUES ('second-shared', 'shared')",
    "two shared cells"
  );
  await dbRefuses(
    `INSERT INTO data_cells (code, kind) VALUES ('${cellCode}-x', 'dedicated')`,
    "a dedicated cell with nowhere to connect"
  );
  await dbRefuses(
    `INSERT INTO data_cells (code, kind, connection_env) VALUES ('${cellCode}-y', 'dedicated', 'postgres://user:secret@host/db')`,
    "a connection string where the setting NAME belongs"
  );
  await dbRefuses(
    `UPDATE store_placements SET state = 'moving' WHERE store_id = '${store.id}'`,
    "an unknown state"
  );
  const dedicated = await prisma.dataCell.create({
    data: { code: cellCode, kind: "dedicated", connectionEnv: SETTING, note: "اختبار" },
  });
  await prisma.storePlacement.update({
    where: { storeId: store.id },
    data: { cellId: dedicated.id },
  });
  await dbRefuses(
    `DELETE FROM data_cells WHERE id = '${dedicated.id}'`,
    "deleting a cell that serves a store"
  );
  summary.registryRefuses = 5;

  // ── 3. the router answers from the row ──────────────────────────────────
  forgetPlacement(store.id);
  delete process.env[SETTING];
  await refusedBy(dbForStore(store.id), "STORE_ENVIRONMENT_UNAVAILABLE");
  process.env[SETTING] = testUrl;
  const cellClient = await dbForStore(store.id);
  assert.notEqual(cellClient, prisma, "a dedicated store is served by its own cell's client");
  assert.equal(
    await cellClient.store.count({ where: { id: store.id } }),
    1,
    "and that client reads"
  );
  assert.equal(await dbForStore(store.id), cellClient, "one client per cell, reused");
  assert.equal((await placementOf(store.id)).cell.code, cellCode);

  await prisma.storePlacement.update({
    where: { storeId: store.id },
    data: { state: "read_only" },
  });
  forgetPlacement(store.id);
  assert.ok(await dbForStore(store.id), "a store being copied still reads");
  await refusedBy(dbForStoreWrite(store.id), "STORE_TEMPORARILY_READ_ONLY");

  const shared = await prisma.dataCell.findFirstOrThrow({ where: { kind: "shared" } });
  await prisma.storePlacement.update({
    where: { storeId: store.id },
    data: { cellId: shared.id, state: "serving" },
  });
  forgetPlacement(store.id);
  assert.equal(
    await dbForStoreWrite(store.id),
    prisma,
    "back in the shared cell: the platform's client"
  );
  await cellClient.$disconnect();
  await assert.rejects(
    dbForStore("00000000-0000-4000-8000-000000000000"),
    (error) => error.status === 404 && error.code === "STORE_NOT_FOUND",
    "a store with no placement is not found — never routed by guess"
  );
  summary.router = ["shared", "dedicated", "missing setting → 503", "read_only refuses writes"];

  // ── 4. the owner sees it; nobody else does ──────────────────────────────
  await prisma.storePlacement.update({
    where: { storeId: store.id },
    data: { cellId: dedicated.id },
  });
  const ownerEmail = `${testId}.owner@codiq.test`;
  const ownerPassword = "DataCellsOwner!2026";
  await request("/auth/platform/register", {
    method: "POST",
    body: { email: ownerEmail, password: ownerPassword, displayName: "مالك البيئات" },
  });
  const ownerToken = (
    await request("/auth/platform/login", {
      method: "POST",
      body: { email: ownerEmail, password: ownerPassword },
    })
  ).payload.accessToken;
  const cells = await request("/platform/data-cells", { token: ownerToken });
  assert.equal(cells.status, 200, JSON.stringify(cells.payload));
  const mine = cells.payload.cells.find((cell) => cell.code === cellCode);
  assert.deepEqual(
    [mine.kindLabel, mine.connectionSetting, mine.stores],
    ["مستقلّة", SETTING, 1],
    "the owner sees the cell, the NAME of its setting and its store count"
  );
  assert.ok(
    cells.payload.cells.some((cell) => cell.kind === "shared" && cell.kindLabel === "مشتركة")
  );
  assert.ok(
    !JSON.stringify(cells.payload).includes(testUrl),
    "the connection string itself never leaves the server"
  );
  const listed = await request("/platform/stores?limit=100", { token: ownerToken });
  const row = listed.payload.stores.find((entry) => entry.slug === testId);
  assert.deepEqual(
    [row.placement.cell.code, row.placement.cell.kind, row.placement.state],
    [cellCode, "dedicated", "serving"],
    "the owner's store list says where each store's data lives"
  );

  const merchantToken = (
    await request("/auth/merchant/login", {
      method: "POST",
      body: { identifier: `${testId}.merchant@codiq.test`, password: "DataCellsMerchant!2026" },
    })
  ).payload.accessToken;
  assert.ok(
    [401, 403].includes((await request("/platform/data-cells", { token: merchantToken })).status)
  );
  assert.equal((await request("/platform/data-cells")).status, 401);
  summary.ownerView = true;

  // ── 5. the owner's two answers (ق-255), held by the database ────────────
  // a separated store leaves Codiq market, and cannot come back while it lives apart
  await prisma.storePlacement.update({ where: { storeId: store.id }, data: { cellId: shared.id } });
  await prisma.store.update({
    where: { id: store.id },
    data: { marketStatus: "listed", marketStatusAt: new Date(), marketListedAt: new Date() },
  });
  await prisma.storePlacement.update({
    where: { storeId: store.id },
    data: { cellId: dedicated.id },
  });
  const afterMove = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
  assert.equal(
    afterMove.marketStatus,
    "delisted",
    "placed in a dedicated cell, the store left the market"
  );
  for (const status of ["listed", "pending"])
    await assert.rejects(
      prisma.store.update({ where: { id: store.id }, data: { marketStatus: status } }),
      /CODIQ_STORE_SEPARATED/,
      `a separated store cannot be «${status}»`
    );
  // the unit of separation is the merchant: his next store is born in his cell, and none leaves it
  await dbRefuses(
    `INSERT INTO merchant_placements (merchant_id, cell_id) VALUES ('${store.merchantId}', '${shared.id}')`,
    "a merchant «placed» in the shared cell — that is the absence of a row"
  );
  await prisma.merchantPlacement.create({
    data: { merchantId: store.merchantId, cellId: dedicated.id },
  });
  const second = await prisma.store.create({
    data: {
      merchantId: store.merchantId,
      name: `فرع ${testId}`,
      slug: `${testId}-b`,
      defaultSubdomain: `${testId}-b`,
    },
  });
  const born = await prisma.storePlacement.findUniqueOrThrow({ where: { storeId: second.id } });
  assert.equal(born.cellId, dedicated.id, "a separated merchant's new store is born in his cell");
  await assert.rejects(
    prisma.storePlacement.update({ where: { storeId: second.id }, data: { cellId: shared.id } }),
    /CODIQ_MERCHANT_CELL_SPLIT/,
    "a separated merchant's stores are not split across environments"
  );
  summary.ownerDecisions = ["separated store leaves the market", "the merchant moves whole"];

  // ── 6. the review's faults (ق-256), each as the first real move would meet it ─────────────
  const other = await registerMerchantDirect({
    ownerName: "تاجر ثانٍ",
    businessName: "متجر ثانٍ",
    phone: `+96476${suffix}`,
    email: `${testId}.second@codiq.test`,
    password: "DataCellsSecond!2026",
  });
  const third = await prisma.store.create({
    data: {
      merchantId: other.payload.account.id,
      name: `ثالث ${testId}`,
      slug: `${testId}-c`,
      defaultSubdomain: `${testId}-c`,
    },
  });
  merchantIds.push(third.merchantId);
  // the ADR's order — home row first, then each store, starting with `read_only` — now runs
  await prisma.merchantPlacement.create({
    data: { merchantId: third.merchantId, cellId: dedicated.id },
  });
  const before = await prisma.storePlacement.findUniqueOrThrow({ where: { storeId: third.id } });
  await new Promise((resolve) => setTimeout(resolve, 20));
  await prisma.storePlacement.update({
    where: { storeId: third.id },
    data: { state: "read_only" },
  });
  const after = await prisma.storePlacement.findUniqueOrThrow({ where: { storeId: third.id } });
  assert.equal(
    after.state,
    "read_only",
    "a separated merchant's still-shared store can start its move"
  );
  assert.ok(after.updatedAt > before.updatedAt, "and the placement records when it changed");
  // re-homing with his stores left behind is refused
  const spare = await prisma.dataCell.create({
    data: { code: `${cellCode}-b`, kind: "dedicated", connectionEnv: SETTING },
  });
  await assert.rejects(
    prisma.merchantPlacement.update({
      where: { merchantId: third.merchantId },
      data: { cellId: spare.id },
    }),
    /CODIQ_MERCHANT_CELL_SPLIT/,
    "a merchant's home does not move without his stores"
  );
  // only an active cell takes a store; a retired one serves nobody
  await prisma.merchantPlacement.delete({ where: { merchantId: third.merchantId } });
  await prisma.dataCell.update({ where: { id: spare.id }, data: { status: "provisioning" } });
  await assert.rejects(
    prisma.storePlacement.update({ where: { storeId: third.id }, data: { cellId: spare.id } }),
    /CODIQ_CELL_NOT_ACTIVE/,
    "a store is not placed in a cell that is not ready"
  );
  await prisma.dataCell.update({ where: { id: spare.id }, data: { status: "active" } });
  await prisma.storePlacement.update({
    where: { storeId: third.id },
    data: { cellId: spare.id, state: "serving" },
  });
  await prisma.dataCell.update({ where: { id: spare.id }, data: { status: "retired" } });
  forgetPlacement(third.id);
  await refusedBy(dbForStore(third.id), "STORE_ENVIRONMENT_UNAVAILABLE");
  await prisma.dataCell.update({ where: { id: spare.id }, data: { status: "active" } });
  // the write path never trusts the cache: another instance may have just set the store read-only
  forgetPlacement(third.id);
  assert.ok(await dbForStore(third.id), "cached as serving");
  await prisma.storePlacement.update({
    where: { storeId: third.id },
    data: { state: "read_only" },
  });
  assert.ok(await dbForStore(third.id), "a read may use the cached row");
  await refusedBy(dbForStoreWrite(third.id), "STORE_TEMPORARILY_READ_ONLY");
  // a move and a listing request at the same moment: the listing waits for the move, then is refused
  await prisma.storePlacement.update({
    where: { storeId: third.id },
    data: { cellId: shared.id, state: "serving" },
  });
  const mover = new pg.Client({ connectionString: testUrl });
  const lister = new pg.Client({ connectionString: testUrl });
  await mover.connect();
  await lister.connect();
  try {
    await mover.query("BEGIN");
    await mover.query("UPDATE store_placements SET cell_id = $1 WHERE store_id = $2", [
      spare.id,
      third.id,
    ]);
    const listing = lister.query(
      "UPDATE stores SET market_status = 'pending', market_status_at = now() WHERE id = $1",
      [third.id]
    );
    // Listened to before the commit that refuses it: the answer can come before the commit's own.
    const refused = assert.rejects(
      listing,
      /CODIQ_STORE_SEPARATED/,
      "the listing saw the move and was refused"
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    await mover.query("COMMIT");
    await refused;
  } finally {
    await mover.end();
    await lister.end();
  }
  summary.reviewFixes = ["move order", "re-homing", "cell status", "fresh writes", "listing race"];

  console.log(JSON.stringify({ suite: "data-cells", status: "passed", summary }, null, 2));
} finally {
  if (store) merchantIds.push(store.merchantId);
  // back to the shared cell: each merchant's home first, then every store he has
  const shared = await prisma.dataCell.findFirst({ where: { kind: "shared" } });
  for (const merchantId of merchantIds) {
    await prisma.merchantPlacement.deleteMany({ where: { merchantId } }).catch(() => undefined);
    await prisma.dataCell.updateMany({ data: { status: "active" } }).catch(() => undefined);
    await prisma.storePlacement
      .updateMany({
        where: { store: { merchantId } },
        data: { cellId: shared.id, state: "serving" },
      })
      .catch(() => undefined);
  }
  await prisma.dataCell
    .deleteMany({ where: { code: { startsWith: "dedicated-" } } })
    .catch(() => undefined);
  server.close();
  await prisma.$disconnect();
}
