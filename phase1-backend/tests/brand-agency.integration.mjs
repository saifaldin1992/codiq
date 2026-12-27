/**
 * ق-538 — «وكيل معتمد».
 *
 *   1. A merchant sends the paper of ONE brand: a photo and the day it ends. Nothing shows by
 *      itself, a second paper waits its turn, and one that has ended is refused.
 *   2. The owner — not a merchant, not the owner's staff — sees it. A refusal needs its reason,
 *      which reaches the merchant in the list of brands and by mail; the photo is deleted.
 *   3. Accepted, the badge shows on that brand's products in the store and in the market, and on
 *      no other brand's. The owner's date counts, not the merchant's.
 *   4. It ends by itself after the paper's last day, and does not follow a renamed brand.
 *   5. The owner takes it back, with a reason. The platform's log holds every answer.
 *   6. A brand deleted while its paper waits takes the photo with it.
 *
 * Run: pnpm brand-agency:test
 */
import assert from "node:assert/strict";
import { HeadObjectCommand } from "@aws-sdk/client-s3";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";
import { platformOwnerToken, supervisorToken, uploadPng } from "./helpers/platform-owner.mjs";
import { pictureIn } from "./helpers/market-fields.mjs";

process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
const testId = `agy${Date.now().toString(36)}`;
const moto = await startMotoBucket(5239, `codiq-${testId}`);
const { merchantWithOneStore } = await import("./helpers/merchant-sign-in.mjs");
const { startTestApi } = await import("./helpers/json-app.mjs");
const api = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "brand-agency-test-secret-only-not-for-production"
);
const { prisma, server, base, request } = api;
const { renderMessage } = await import("../src/notifications/outbox/render.ts");

/** A day in Baghdad, `after` days from today. */
const day = (after) =>
  new Date(Date.now() + 3 * 3_600_000 + after * 86_400_000).toISOString().slice(0, 10);
const inBucket = (key) =>
  moto.s3.send(new HeadObjectCommand({ Bucket: moto.bucket, Key: key })).then(
    () => true,
    () => false
  );

const created = [];
try {
  const signUp = async (tag, digit) => {
    const phone = `+96477${digit}${String(Date.now()).slice(-7)}`;
    const who = { testId, tag, phone, password: "BrandAgency!2026" };
    const made = await merchantWithOneStore(request, prisma, who);
    created.push(made.id);
    return made;
  };
  const store = await signUp("a", 1);
  const other = await signUp("b", 2);
  const listed = { marketStatus: "listed", marketStatusAt: new Date(), marketListedAt: new Date() };
  await prisma.store.update({ where: { id: store.id }, data: listed });
  const owner = await platformOwnerToken(request, testId);
  const brandsPath = `/merchant/stores/${store.slug}/brands`;
  const brandWith = async (name) => {
    const made = await request(brandsPath, { method: "POST", token: store.token, body: { name } });
    assert.equal(made.status, 201, JSON.stringify(made.payload));
    const brandId = made.payload.brand.id;
    const product = await prisma.product.create({
      data: {
        storeId: store.id,
        images: pictureIn(store.id),
        sku: name,
        name,
        priceIqd: 9000,
        stockQuantity: 5,
        brandId,
      },
    });
    return { id: brandId, product };
  };
  const nour = await brandWith("نور");
  const plain = await brandWith("نسيج");
  const send = (brandId, fields, token = store.token) =>
    uploadPng(api, `${brandsPath}/${brandId}/agency`, token, fields);
  const mine = async (brandId) => {
    const { payload } = await request(brandsPath, { token: store.token });
    return payload.brands.find((brand) => brand.id === brandId).agency;
  };
  const inStore = async ({ id }) =>
    (await request(`/store/${store.slug}/products/${id}`)).payload.product.brand.agency;
  const inMarket = async ({ id }) =>
    (await request(`/market/products/${id}`)).payload.product.agency;
  const queue = async (filter) => {
    const path = `/platform/brand-agencies?filter=${filter}&limit=100`;
    const { payload } = await request(path, { token: owner });
    return payload.agencies.filter((one) => one.store.slug === store.slug);
  };
  const answer = (id, body, token = owner) =>
    request(`/platform/brand-agencies/${id}/answer`, { method: "POST", token, body });
  const paperOf = (id) => prisma.brandAgency.findUniqueOrThrow({ where: { id } });

  // ── 1. ───────────────────────────────────────────────────────────────────
  assert.deepEqual(await mine(nour.id), { badge: null, lastPaper: null });
  assert.equal((await send(nour.id, { endsOn: day(-1) })).payload.error.code, "AGENCY_PAPER_ENDED");
  assert.equal((await send(nour.id, { endsOn: "2027-13-40" })).status, 422);
  assert.equal((await send(crypto.randomUUID(), { endsOn: day(9) })).status, 404);
  const foreign = await send(nour.id, { endsOn: day(9) }, other.token);
  assert.ok([403, 404].includes(foreign.status), `another store's brand: ${foreign.status}`);
  const sent = await send(nour.id, { endsOn: day(90) });
  assert.equal(sent.status, 201, JSON.stringify(sent.payload));
  assert.equal(
    (await send(nour.id, { endsOn: day(9) })).payload.error.code,
    "AGENCY_PAPER_WAITING"
  );
  assert.equal(await inStore(nour.product), null, "nothing shows before the owner's answer");
  assert.equal(await inMarket(nour.product), null);
  assert.equal((await mine(nour.id)).badge, null);
  assert.equal((await mine(nour.id)).lastPaper.status, "pending");

  // ── 2. ───────────────────────────────────────────────────────────────────
  const [waiting] = await queue("pending");
  assert.deepEqual([waiting.brandName, waiting.endsOn], ["نور", day(90)]);
  const supervisor = await supervisorToken(prisma, testId);
  const paperPath = `/platform/brand-agencies/${waiting.id}/paper`;
  for (const token of [store.token, supervisor]) {
    const headers = { authorization: `Bearer ${token}` };
    assert.ok((await fetch(`${base}${paperPath}`, { headers })).status >= 401);
    assert.ok((await answer(waiting.id, { decision: "approve" }, token)).status >= 401);
  }
  const seen = await fetch(`${base}${paperPath}`, {
    headers: { authorization: `Bearer ${owner}` },
  });
  assert.deepEqual([seen.status, seen.headers.get("cache-control")], [200, "no-store"]);
  const { objectKey } = await paperOf(waiting.id);
  assert.equal((await answer(waiting.id, { decision: "reject" })).status, 422, "with its reason");
  const note = "الختم غير ظاهر في الصورة.";
  assert.equal((await answer(waiting.id, { decision: "reject", note })).status, 200);
  assert.equal(await inBucket(objectKey), false, "seen, then deleted");
  assert.equal((await request(paperPath, { token: owner })).status, 404);
  const refused = await mine(nour.id);
  assert.deepEqual([refused.lastPaper.status, refused.lastPaper.note], ["rejected", note]);
  assert.equal(await inStore(nour.product), null, "a refused paper shows nothing");
  const mails = () =>
    prisma.notificationOutbox.findMany({
      where: { storeId: store.id, eventType: "brand.agency_answered" },
      orderBy: { createdAt: "asc" },
    });
  const [told] = await mails();
  assert.equal(
    told.recipient,
    (
      await prisma.store.findUniqueOrThrow({
        where: { id: store.id },
        select: { merchant: { select: { email: true } } },
      })
    ).merchant.email
  );
  assert.match(renderMessage(told).body, /الختم غير ظاهر/);

  // ── 3. ───────────────────────────────────────────────────────────────────
  assert.equal((await send(nour.id, { endsOn: day(90) })).status, 201);
  const [second] = await queue("pending");
  const ended = await answer(second.id, { decision: "approve", endsOn: day(-1) });
  assert.equal(ended.payload.error.code, "AGENCY_PAPER_ENDED");
  assert.equal((await answer(second.id, { decision: "approve", endsOn: day(30) })).status, 200);
  assert.equal((await answer(second.id, { decision: "approve" })).status, 404, "answered once");
  const badge = { brandName: "نور", endsOn: day(30) };
  assert.deepEqual(await inStore(nour.product), badge);
  assert.deepEqual(await inMarket(nour.product), badge);
  assert.deepEqual((await mine(nour.id)).badge, badge);
  assert.equal(await inStore(plain.product), null, "for one brand, not for the store");
  assert.equal(await inMarket(plain.product), null);
  const brands = (await request(`/store/${store.slug}/brands`)).payload.brands;
  assert.deepEqual(Object.fromEntries(brands.map((brand) => [brand.name, brand.agency])), {
    نور: badge,
    نسيج: null,
  });
  assert.equal((await queue("approved")).length, 1);

  // ── 4. ───────────────────────────────────────────────────────────────────
  const endsOn = (after) =>
    prisma.brandAgency.update({
      where: { id: second.id },
      data: { paperEndsOn: new Date(day(after)) },
    });
  await endsOn(0);
  assert.equal((await inStore(nour.product)).endsOn, day(0), "the last day is a day it shows");
  await endsOn(-1);
  assert.equal(await inStore(nour.product), null, "over by itself");
  assert.equal(await inMarket(nour.product), null);
  assert.equal((await queue("approved")).length, 0);
  await endsOn(30);
  const rename = (name) =>
    request(`${brandsPath}/${nour.id}`, { method: "PATCH", token: store.token, body: { name } });
  assert.equal((await rename("Samsung")).status, 200);
  assert.equal(await inStore(nour.product), null, "the badge is of the name on the paper");
  assert.equal((await mine(nour.id)).lastPaper.brandName, "نور");
  assert.equal((await rename("نور")).status, 200);
  assert.deepEqual(await inStore(nour.product), badge);

  // ── 5. ───────────────────────────────────────────────────────────────────
  assert.equal((await answer(second.id, { decision: "withdraw" })).status, 422);
  const back = await answer(second.id, { decision: "withdraw", note: "أنهت الشركة الوكالة." });
  assert.equal(back.status, 200, JSON.stringify(back.payload));
  assert.equal(await inStore(nour.product), null);
  assert.equal((await mine(nour.id)).lastPaper.note, "أنهت الشركة الوكالة.");
  assert.deepEqual(
    (await mails()).map((mail) => mail.payload.decision),
    ["reject", "approve", "withdraw"]
  );
  const traced = await prisma.platformAuditEvent.findMany({
    where: { entityId: store.id, action: "store_status_changed" },
  });
  const decisions = traced
    .filter((event) => event.metadata.scope === "brand_agency")
    .map((event) => event.metadata.decision);
  assert.deepEqual(decisions.sort(), ["approve", "reject", "withdraw"]);

  // ── 6. ───────────────────────────────────────────────────────────────────
  assert.equal((await send(plain.id, { endsOn: day(5) })).status, 201);
  const [last] = await queue("pending");
  const held = (await paperOf(last.id)).objectKey;
  assert.equal(await inBucket(held), true);
  const gone = await request(`${brandsPath}/${plain.id}`, { method: "DELETE", token: store.token });
  assert.equal(gone.status, 204);
  assert.equal(await inBucket(held), false, "the photo went with its brand");
  assert.equal((await queue("pending")).length, 0);
  console.log(JSON.stringify({ suite: "brand-agency", ok: true }));
} finally {
  // out of the market again, so a shared database's home page does not show the store
  const unlisted = { marketStatus: "unlisted", marketStatusAt: new Date() };
  await prisma.store.updateMany({ where: { id: { in: created } }, data: unlisted }).catch(() => {});
  server.close();
  moto.stop();
  await prisma.$disconnect();
}
