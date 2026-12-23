/**
 * ق-428 — heavy work does not take the shopper's memory.
 *
 *   1. Turns: so many at once, in order; past the waiting line a new one is told to come back; a
 *      piece of work that fails gives its place to the next.
 *   2. The picture library is loaded by the first picture, never by starting the server, and one
 *      file alone loads it.
 *   3. Pictures uploaded together are processed one at a time, and all of them arrive.
 *   4. A store's full copy (60 MB of pictures) is packed, sent and read back with the server's
 *      memory staying flat.
 *   5. A sheet is read from the database at the pace of whoever is downloading it, and a visitor
 *      who leaves ends the reading.
 *   6. An uploaded file is off the disk when its request ends, accepted or refused.
 *
 * Run: pnpm heavy:work
 */
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import http from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { startTestApi } from "./helpers/json-app.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startMotoBucket, TINY_PNG } from "./helpers/moto-bucket.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MB = 1024 * 1024;
const testId = `heavy-${Date.now()}`;
// A temporary directory of this run alone: what is left in it is what this run left.
const scratch = await mkdtemp(path.join(tmpdir(), "heavy-"));
process.env.TMPDIR = scratch;
const secret = process.env.SESSION_JWT_SECRET ?? "heavy-work-test-secret-only-not-for-production";

// ---------- 1. turns ----------
const { turns } = await import("../src/services/work/gate.ts");
{
  const turn = turns({ atOnce: 2, waiting: 3, busy: "مشغول" });
  const log = [];
  let running = 0;
  let most = 0;
  const doors = [];
  const job = (name) =>
    turn(async () => {
      running += 1;
      most = Math.max(most, running);
      log.push(name);
      await new Promise((open) => doors.push(open));
      running -= 1;
      if (name === "b") throw new Error("b failed");
      return name;
    });
  const jobs = ["a", "b", "c", "d", "e"].map(job);
  await assert.rejects(job("f"), (error) => error.status === 503 && error.code === "SERVER_BUSY");
  const settled = Promise.allSettled(jobs);
  while (log.length < 5 || doors.length) {
    doors.shift()?.();
    await new Promise((next) => setImmediate(next));
  }
  const results = await settled;
  assert.deepEqual(log, ["a", "b", "c", "d", "e"], "in the order they came");
  assert.equal(most, 2, "never more than two at once");
  assert.deepEqual(
    results.map((result) => result.value ?? result.reason.message),
    ["a", "b failed", "c", "d", "e"]
  );
  assert.equal(await turn(async () => "after"), "after", "and the door is open again");
}

// ---------- 2. the picture library ----------
{
  const sources = readdirSync(path.join(root, "src"), { recursive: true })
    .map(String)
    .filter((name) => name.endsWith(".ts"));
  const loaders = sources.filter((name) =>
    /(?:^import (?!type).*from "sharp"|import\("sharp"\))/m.test(
      readFileSync(path.join(root, "src", name), "utf8")
    )
  );
  assert.deepEqual(loaders, [path.join("services", "image-engine.ts")], "one door to sharp");
  const loaded = execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "-e",
      `import("./src/http/app.ts").then(({ createApp }) => {
         createApp();
         const native = process.report.getReport().sharedObjects;
         console.log("NATIVE " + native.filter((name) => /sharp|libvips/.test(name)).length);
         process.exit(0);
       });`,
    ],
    { cwd: root, encoding: "utf8", env: { ...process.env, SESSION_JWT_SECRET: secret } }
  );
  assert.match(loaded, /NATIVE 0/, "the server starts without the picture library");
}

const bucket = await startMotoBucket(4631, `codiq-${testId}`);
const { prisma, server, base, request } = await startTestApi(secret);
const work = path.join(tmpdir(), "codiq-work");
const onDisk = () => (existsSync(work) ? readdirSync(work) : []);
const clearLimits = () => prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");

setFlagsFromString("--expose-gc");
const collect = runInNewContext("gc");
/** The most buffer memory still in use (garbage is collected first) while `run` was at work. */
async function peakBuffers(run) {
  collect();
  const start = process.memoryUsage().arrayBuffers;
  let peak = start;
  const watch = setInterval(() => {
    collect();
    peak = Math.max(peak, process.memoryUsage().arrayBuffers);
  }, 40);
  try {
    const value = await run();
    return { value, grew: (peak - start) / MB };
  } finally {
    clearInterval(watch);
  }
}

/** A GET whose body goes to a file as it arrives, so the test itself holds none of it. */
function downloadTo(file, url, token) {
  return new Promise((done, fail) => {
    http
      .get(url, { headers: { authorization: `Bearer ${token}` } }, (response) => {
        const parts = [];
        response.on("data", (part) => {
          if (file) writeFileSync(file, part, { flag: "a" });
          else parts.push(part);
        });
        response.on("end", () => done({ status: response.statusCode, headers: response.headers }));
        response.on("error", fail);
      })
      .on("error", fail);
  });
}

try {
  const phone = (n) => `+9647${n}${String(Date.now()).slice(-8)}`;
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: phone(7),
    password: "HeavyWork!2026",
  });
  const other = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "b",
    phone: phone(8),
    password: "HeavyWork!2026",
  });
  const productOf = (n) =>
    prisma.product.create({
      data: {
        storeId: store.id,
        sku: `${testId}-${n}`,
        name: `منتج ${n}`,
        priceIqd: 1000,
        stockQuantity: 1,
      },
    });

  // ---------- 3. pictures one at a time ----------
  const sharp = (await import("sharp")).default;
  const photo = await sharp({
    create: { width: 2400, height: 1800, channels: 3, background: "#88aa33" },
  })
    .jpeg()
    .toBuffer();
  const imagesPath = (id) => `/merchant/stores/${store.slug}/catalog/products/${id}/images`;
  async function send(id, files) {
    const form = new FormData();
    for (const [name, bytes, type] of files)
      form.append("images", new Blob([bytes], { type }), name);
    const response = await fetch(`${base}${imagesPath(id)}`, {
      method: "POST",
      headers: { origin: base, authorization: `Bearer ${store.token}` },
      body: form,
    });
    return { status: response.status, payload: await response.json() };
  }
  const first = await productOf(1);
  await clearLimits();
  const { withSharp } = await import("../src/services/image-engine.ts");
  let started = 0;
  let finish;
  // Someone else's picture holds the turn; the uploads below wait for it and are not refused.
  const held = withSharp(async () => {
    await new Promise((done) => (finish = done));
  });
  const uploads = [0, 1, 2].map((n) =>
    send(first.id, [[`${n}.jpg`, photo, "image/jpeg"]]).then((answer) => {
      started += 1;
      return answer;
    })
  );
  await new Promise((next) => setTimeout(next, 400));
  assert.equal(started, 0, "nobody's picture is processed beside another's");
  finish();
  await held;
  for (const answer of await Promise.all(uploads))
    assert.equal(answer.status, 201, JSON.stringify(answer.payload));
  const kept = await prisma.productImage.findMany({ where: { productId: first.id } });
  assert.equal(kept.length, 3);
  assert.deepEqual([kept[0].width, kept[0].height], [1600, 1200]);

  // ---------- 6. nothing of an upload stays ----------
  const wrong = await send(first.id, [
    ["ok.png", TINY_PNG, "image/png"],
    ["fake.png", Buffer.from("not a picture"), "image/png"],
  ]);
  assert.equal(wrong.status, 422, JSON.stringify(wrong.payload));
  await new Promise((next) => setTimeout(next, 100));
  assert.deepEqual(onDisk(), [], "accepted or refused, the uploaded files are gone");

  // ---------- 4. a large copy, with flat memory ----------
  // 30 pictures of 2 MB: a real header so the restore takes them for WebP, then noise.
  const noise = Buffer.alloc(2 * MB);
  for (let at = 0; at < noise.length; at += 4) noise.writeUInt32LE((at * 2654435761) >>> 0, at);
  for (let n = 0; n < 30; n += 1) {
    const product = await productOf(100 + n);
    const objectKey = `products/${store.id}/${product.id}/${n}.webp`;
    noise.writeUInt32LE(n, 64);
    await bucket.s3.send(
      new PutObjectCommand({ Bucket: bucket.bucket, Key: objectKey, Body: noise })
    );
    await prisma.productImage.create({
      data: {
        storeId: store.id,
        productId: product.id,
        objectKey,
        contentType: "image/webp",
        byteSize: noise.length,
        sortOrder: 0,
      },
    });
  }
  const copy = path.join(scratch, "copy.zip");
  await clearLimits();
  const packed = await peakBuffers(() =>
    downloadTo(copy, `${base}/merchant/stores/${store.slug}/export/full.zip`, store.token)
  );
  assert.equal(packed.value.status, 200);
  const size = Number(packed.value.headers["content-length"]) / MB;
  assert.ok(size > 60, `the copy holds the pictures: ${size.toFixed(1)} MB`);
  assert.ok(packed.grew < 25, `packing held ${packed.grew.toFixed(1)} MB of a ${size | 0} MB copy`);
  execFileSync("unzip", ["-tq", copy]);

  await clearLimits();
  // Sent by another process: only the server's own memory is measured.
  const read = await peakBuffers(async () => {
    const { stdout } = await promisify(execFile)("curl", [
      "-sS",
      "-H",
      `origin: ${base}`,
      "-H",
      `authorization: Bearer ${other.token}`,
      "-F",
      `file=@${copy};type=application/zip`,
      "-w",
      "\n%{http_code}",
      `${base}/merchant/stores/${other.slug}/export/restore?dryRun=true`,
    ]);
    const [body, status] = stdout.split(/\n(?=\d+$)/);
    return { status: Number(status), payload: JSON.parse(body) };
  });
  assert.equal(read.value.status, 200, JSON.stringify(read.value.payload));
  assert.equal(read.value.payload.images, 33);
  assert.ok(
    read.grew < 40,
    `reading back held ${read.grew.toFixed(1)} MB of a ${size | 0} MB copy`
  );

  // ---------- 5. a slow reader, and one who leaves ----------
  const { sendRows } = await import("../src/http/large-uploads.ts");
  const row = "س".repeat(4096);
  const slow = { written: 0, ended: null };
  const rows = http.createServer((incoming, response) => {
    sendRows(response, async (write) => {
      for (let n = 0; n < 20_000; n += 1) {
        await write(row);
        slow.written += 1;
      }
    }).then(
      () => (slow.ended = "ended"),
      (error) => (slow.ended = error)
    );
  });
  await new Promise((ready) => rows.listen(0, "127.0.0.1", ready));
  const reader = http.get({ port: rows.address().port, host: "127.0.0.1" });
  const body = await new Promise((arrived) => reader.on("response", arrived));
  body.pause();
  await new Promise((next) => setTimeout(next, 400));
  const waiting = slow.written;
  assert.ok(waiting < 2_000, `a reader who takes nothing stops the reading: ${waiting} rows`);
  await new Promise((next) => setTimeout(next, 200));
  assert.equal(slow.written, waiting, "and it stays stopped");
  reader.destroy();
  for (let left = 50; slow.ended === null && left > 0; left -= 1)
    await new Promise((next) => setTimeout(next, 20));
  assert.equal(slow.ended, "ended", "a reader who leaves ends it, and it is nobody's error");
  assert.ok(slow.written < 2_000, "without reading the rest");
  rows.close();

  assert.deepEqual(onDisk(), [], "and nothing is left on the disk");
  console.log(
    JSON.stringify({
      suite: "heavy-work",
      status: "passed",
      copyMb: Math.round(size),
      packingHeldMb: Math.round(packed.grew),
      readingHeldMb: Math.round(read.grew),
    })
  );
} finally {
  server.close();
  await prisma.$disconnect();
  bucket.stop();
  await rm(scratch, { recursive: true, force: true });
}
