/**
 * ق-495 — the products file is one a merchant makes in Excel.
 *
 *   1. The ready file downloads as a workbook with the columns in Arabic, and comes back in whole.
 *   2. What another program saved reads the same: shared texts, a second sheet, a line left empty,
 *      long numbers, either digits, «نعم» and «لا». A mistake is told by the row Excel shows.
 *   3. Every product of the store leaves in a workbook that another store takes as it is.
 *   4. A CSV with «;» between its columns, or with the codes for headings, is still taken.
 *   5. An old .xls, a broken workbook and one that swells past its limit are refused in words.
 *   6. A member of the team downloads his store's file with the permission for it, and no other.
 *
 * Run: pnpm product-sheet:test
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { startTestApi } from "./helpers/json-app.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";

const testId = `psheet-${Date.now()}`;
const { prisma, server, base, request } = await startTestApi(
  process.env.SESSION_JWT_SECRET ?? "product-sheet-test-secret-only-not-for-production"
);
const { writeZip } = await import("../src/services/export/zip.ts");
const { readProductSheet } = await import("../src/services/product-sheet/read.ts");
const { productSheetColumns, PRODUCT_SHEET_COLUMNS } =
  await import("../../shared/merchant/product-sheet.ts");
const scratch = mkdtempSync(path.join(tmpdir(), "product-sheet-"));
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function get(where, token) {
  const response = await fetch(`${base}${where}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const bytes = Buffer.from(await response.arrayBuffer());
  return { status: response.status, type: response.headers.get("content-type"), bytes };
}

async function send(store, bytes, { dryRun = false, name = "products.xlsx" } = {}) {
  await prisma.$executeRawUnsafe("TRUNCATE TABLE storefront_rate_limits");
  const form = new FormData();
  form.append("file", new Blob([bytes]), name);
  const query = dryRun ? "?dryRun=true" : "";
  const response = await fetch(
    `${base}/merchant/stores/${store.slug}/catalog/import/products${query}`,
    {
      method: "POST",
      headers: { origin: base, authorization: `Bearer ${store.token}` },
      body: form,
    }
  );
  return { status: response.status, payload: await response.json().catch(() => null) };
}

let made = 0;
/** A workbook as Excel saves one: its texts apart, its first sheet not named sheet1. */
async function workbook(sheet, texts = [], extra = {}) {
  const at = path.join(scratch, `${(made += 1)}.xlsx`);
  const parts = {
    "xl/workbook.xml":
      '<workbook xmlns:r="r"><sheets><sheet name="أ" sheetId="4" r:id="rId7"/>' +
      '<sheet name="ب" sheetId="5" r:id="rId8"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      '<Relationships><Relationship Id="rId8" Target="worksheets/other.xml"/>' +
      '<Relationship Id="rId7" Target="/xl/worksheets/first.xml"/></Relationships>',
    "xl/worksheets/first.xml": `<worksheet><sheetData>${sheet}</sheetData></worksheet>`,
    "xl/worksheets/other.xml": "<worksheet><sheetData/></worksheet>",
    "xl/sharedStrings.xml": `<sst>${texts.map((text) => `<si>${text}</si>`).join("")}</sst>`,
    ...extra,
  };
  await writeZip(at, async (zip) => {
    for (const [name, text] of Object.entries(parts)) await zip.add(name, Buffer.from(text));
  });
  return readFileSync(at);
}

const text = (word) => `<t>${word}</t>`;
const at = (cell, index) => `<c r="${cell}" t="s"><v>${index}</v></c>`;
const refused = async (store, bytes, code) => {
  const answer = await send(store, bytes, { dryRun: true });
  assert.equal(answer.status, 422, JSON.stringify(answer.payload));
  assert.equal(answer.payload.error.code, code);
  assert.match(answer.payload.error.message, /xlsx/, "and how to make it right");
};
const variantOf = (store, sku) =>
  prisma.productVariant.findFirst({
    where: { storeId: store.id, sku },
    include: { product: { include: { category: true } } },
  });

try {
  const storeOf = (tag, n) =>
    merchantWithOneStore(request, prisma, {
      testId,
      tag,
      phone: `+9647${n}${String(Date.now()).slice(-8)}`,
      password: "ProductSheet!2026",
    });
  const a = await storeOf("a", 7);
  const b = await storeOf("b", 8);

  // ---------- 1. the ready file ----------
  const ready = await get(`/merchant/stores/${a.slug}/export/products-ready.xlsx`, a.token);
  assert.equal(ready.status, 200);
  assert.equal(ready.type, XLSX);
  const [headings] = await readProductSheet(ready.bytes, 10);
  assert.deepEqual(headings.cells, Object.values(PRODUCT_SHEET_COLUMNS), "headings in Arabic");
  const preview = await send(a, ready.bytes, { dryRun: true });
  assert.deepEqual(
    [preview.status, preview.payload.newProducts, preview.payload.newVariants],
    [200, 1, 1],
    JSON.stringify(preview.payload)
  );
  assert.equal(
    await prisma.product.count({ where: { storeId: a.id } }),
    0,
    "a check writes nothing"
  );
  assert.equal((await send(a, ready.bytes)).status, 201);
  const shirt = await variantOf(a, "SHIRT-1-R");
  assert.deepEqual(shirt.options, { اللون: "أحمر", القياس: "كبير" }, "qualities in words");
  assert.equal(shirt.product.category.name, "قمصان");

  // ---------- 2. another program's workbook ----------
  const words = ["رمز المنتج", "اسم المنتج", "رمز الخيار", "السعر", "منشور"].map(text);
  words.push(text("عطر &amp; بخور"), text("٢٥٬٠٠٠"), text("لا"));
  words.push(`<r>${text("شا")}</r><r>${text("ي")}</r><rPh>${text("x")}</rPh>`, text("مجاني"));
  const head = ["A", "B", "C", "D", "E"].map((letter, index) => at(`${letter}1`, index)).join("");
  const good =
    `<row r="1">${head}</row><row r="2"/><row r="3"><c r="A3"><v>9.647801234567E+12</v></c>` +
    `${at("B3", 5)}${at("D3", 6)}${at("E3", 7)}</row>`;
  const saved = await send(a, await workbook(good, words));
  assert.equal(saved.status, 201, JSON.stringify(saved.payload));
  const perfume = await variantOf(a, "9647801234567");
  assert.equal(perfume.product.name, "عطر & بخور");
  assert.equal(perfume.priceIqd, 25_000, "«٢٥٬٠٠٠» is twenty-five thousand");
  assert.equal(perfume.isActive, false, "«لا»");
  const tea =
    `<row r="1">${head}</row><row r="5"><c r="A5" t="str"><f>A1</f><v>TEA</v></c>` +
    `${at("B5", 8)}${at("D5", 9)}</row>`;
  const wrong = await send(a, await workbook(tea, words), { dryRun: true });
  assert.deepEqual(
    wrong.payload.errors.map(({ row, column, code }) => [row, column, code]),
    [[5, "price_iqd", "INVALID_NUMBER"]],
    "the row Excel shows"
  );
  assert.ok(!/[a-z]/i.test(wrong.payload.errors[0].message), "and no code in the words");
  const columns = "product_sku,product_name,variant_sku,price_iqd,stock_quantity,low_stock_threshold";
  // ق-546: a phone number pasted under the price is that row's mistake, before anything is saved.
  for (const [column, cells] of [
    ["price_iqd", ["7801234567", "3", "2"]],
    ["stock_quantity", ["9000", "7801234567", "2"]],
    ["low_stock_threshold", ["9000", "3", "2147483648"]],
  ]) {
    const file = `${columns}\nBIG,شاي,BIG-1,${cells}\n`;
    const { status, payload } = await send(a, Buffer.from(file), { dryRun: true, name: "big.csv" });
    assert.equal(status, 200, JSON.stringify(payload));
    assert.deepEqual(
      payload.errors.map((error) => [error.row, error.column, error.code]),
      [[2, column, "INVALID_NUMBER"]]
    );
    assert.match(payload.errors[0].message, /أكبر من المسموح/, "and says it is too large");
  }
  const [, teaRow] = await readProductSheet(await workbook(tea, words), 10);
  assert.equal(teaRow.cells[1], "شاي", "a word in two pieces is one word");

  // ---------- 3. out of one store and into another ----------
  await prisma.productVariant.updateMany({
    where: { storeId: a.id, sku: "SHIRT-1-B" },
    data: { options: { "لون: ثانٍ": "=1+1", مقاس: 42 } },
  });
  await prisma.product.updateMany({
    where: { storeId: a.id, sku: "SHIRT-1" },
    data: { description: "سطر أول\nسطر ثانٍ <b>&\u0001" },
  });
  const out = await get(`/merchant/stores/${a.slug}/export/products.xlsx`, a.token);
  assert.equal(out.status, 200);
  assert.equal(out.type, XLSX);
  const into = await send(b, out.bytes);
  assert.equal(into.status, 201, JSON.stringify(into.payload));
  const [red, blue] = [await variantOf(b, "SHIRT-1-R"), await variantOf(b, "SHIRT-1-B")];
  assert.deepEqual(red.options, shirt.options);
  assert.deepEqual(blue.options, { "لون: ثانٍ": "=1+1", مقاس: 42 }, "what words cannot carry");
  assert.equal(red.product.description, "سطر أول\nسطر ثانٍ <b>&");
  assert.equal(red.priceIqd, 25_000);

  // ---------- 4. a CSV ----------
  const semicolons = "\uFEFFرمز المنتج;اسم المنتج;رمز الخيار;السعر\r\nSEMI;قلم, أزرق;SEMI;1000\r\n";
  assert.equal((await send(a, semicolons, { name: "a.csv" })).status, 201);
  assert.equal((await variantOf(a, "SEMI")).product.name, "قلم, أزرق");
  const codes = `${productSheetColumns.join(",")}\nCODES,دفتر,,,false,CODES,,2000,1,0,true,\n`;
  assert.equal((await send(a, codes, { name: "a.csv" })).status, 201);
  const unknown = await send(a, "رمز المنتج,لون غريب\nX,1\n", { dryRun: true });
  assert.ok(
    unknown.payload.errors.some(({ column, code }) => column === "لون غريب" && /UNKNOWN/.test(code))
  );

  // ---------- 5. what it cannot read ----------
  const old = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(600)]);
  await refused(a, old, "SHEET_OLD_EXCEL");
  await refused(a, out.bytes.subarray(0, out.bytes.length - 40), "SHEET_UNREADABLE");
  const lost = { "xl/_rels/workbook.xml.rels": "<Relationships/>" };
  await refused(a, await workbook(good, words, lost), "SHEET_UNREADABLE");
  const far = '<row r="1"><c r="ZZZ1"><v>1</v></c></row>';
  await refused(a, await workbook(far, []), "SHEET_UNREADABLE");
  const swollen = await workbook(good, words, { "xl/media/a.xml": " ".repeat(60 * 1024 * 1024) });
  assert.ok(swollen.length < 1024 * 1024, "small on the way in");
  await refused(a, swollen, "SHEET_UNREADABLE");

  // ---------- 6. whose file it is ----------
  for (const name of ["products.xlsx", "products-ready.xlsx"]) {
    const other = await get(`/merchant/stores/${a.slug}/export/${name}`, b.token);
    assert.ok([403, 404].includes(other.status), `another merchant: ${other.status}`);
    assert.ok(!other.type.includes(XLSX));
  }

  console.log("product-sheet: ok");
} finally {
  rmSync(scratch, { recursive: true, force: true });
  server.close();
  await prisma.$disconnect();
}
