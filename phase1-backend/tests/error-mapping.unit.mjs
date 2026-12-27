/**
 * Review batch 15 — every way `classifyError` answers, held by the code each one must give.
 *
 * The error envelope is a contract: the client and the translation build on the CODE. The
 * mapping in http/errors.ts turns a thrown thing — an HttpError, a database trigger's refusal,
 * an upload limit, a unique or foreign-key violation, a body the parser refused, a lost race —
 * into that code, and most of its branches had no test: a branch could start answering with
 * another code, or fall through to a bare 500, and every suite would stay green. This walks
 * each one with the kind of error that reaches it in production.
 */
import assert from "node:assert/strict";

process.env.DATABASE_URL ??= "postgresql://unused@localhost:5432/unused"; // never connected
const { Prisma } = await import("@prisma/client");
const multer = (await import("multer")).default;
const { classifyError, isSecurityRefusal } = await import("../src/http/errors.ts");
const { HttpError } = await import("../src/auth/auth.errors.ts");

const at = (path = "/api/x") => ({ path });
const known = (code, meta = {}) =>
  new Prisma.PrismaClientKnownRequestError(`prisma ${code}`, { code, clientVersion: "t", meta });
const answer = (error, path) => {
  const { status, error: body, mapped } = classifyError(error, at(path));
  return [status, body.code, mapped];
};

// an HttpError is passed through, its details with it
const thrown = new HttpError(409, "VARIANT_TRASHED", "في السلّة", { trashed: true });
assert.deepEqual(classifyError(thrown, at()).error, {
  code: "VARIANT_TRASHED",
  message: "في السلّة",
  trashed: true,
});

// the database's own refusals, read from the trigger's message
assert.deepEqual(answer(new Error("CODIQ_EMAIL_CONFLICT: taken")), [
  409,
  "EMAIL_RESERVED_FOR_PLATFORM_OWNER",
  true,
]);
assert.deepEqual(answer(new Error("CODIQ_RESERVED_STORE_SLUG")), [
  422,
  "RESERVED_STORE_SLUG",
  true,
]);
assert.deepEqual(answer(new Error("at most 8 internal tags")), [409, "ORDER_TAGS_CONFLICT", true]);
// ق-255: the separation rules the database holds
assert.deepEqual(answer(new Error("CODIQ_STORE_SEPARATED: x")), [
  409,
  "STORE_SEPARATED_FROM_MARKET",
  true,
]);
assert.deepEqual(answer(new Error("CODIQ_MERCHANT_CELL_SPLIT: x")), [
  409,
  "MERCHANT_CELL_SPLIT",
  true,
]);
// ق-256: the two the review found answering a bare 500
assert.deepEqual(answer(new Error("CODIQ_MERCHANT_PLACEMENT_SHARED: x")), [
  409,
  "MERCHANT_PLACEMENT_SHARED",
  true,
]);
assert.deepEqual(answer(new Error("CODIQ_CELL_NOT_ACTIVE: x")), [
  409,
  "DATA_CELL_NOT_ACTIVE",
  true,
]);

// an upload over its ceiling: the code names WHAT was uploaded, by where it was sent
const tooBig = () => new multer.MulterError("LIMIT_FILE_SIZE");
for (const [path, code] of [
  ["/api/merchant/stores/s/catalog/import/products", "CSV_FILE_TOO_LARGE"],
  ["/api/market/search/image", "INVALID_SEARCH_IMAGE"],
  ["/api/merchant/stores/s/market-reels/r/video", "INVALID_REEL_VIDEO"],
  ["/api/store/s/orders/o/prescription", "INVALID_PRESCRIPTION_IMAGE"],
  ["/api/merchant/stores/s/banners", "INVALID_PRODUCT_IMAGE"],
  ["/api/merchant/stores/s/products/p/images", "INVALID_PRODUCT_IMAGE"],
]) {
  const [status, got] = answer(tooBig(), path);
  assert.equal(status, 422, path);
  assert.equal(got, code, path);
}
const unexpected = classifyError(
  new multer.MulterError("LIMIT_UNEXPECTED_FILE"),
  at("/api/x/images")
);
assert.match(unexpected.error.message, /غير صالح/, "a malformed upload is named, not sized");

// a unique violation: the target names the duplicate
for (const [meta, code] of [
  [{ modelName: "Merchant" }, "EMAIL_RESERVED_FOR_PLATFORM_OWNER"],
  [{ modelName: "LedgerEntry", target: ["order_id"] }, "ALREADY_REVERSED"],
  [{ target: ["order_tags_order_tag_unique"] }, "ORDER_TAGS_CONFLICT"],
  [{ target: "product_categories_store_name_key" }, "DUPLICATE_CATEGORY"],
  [{ target: ["coupons_store_code_key"] }, "DUPLICATE_COUPON_CODE"],
  [{ target: ["product_variants_store_sku_key"] }, "DUPLICATE_VARIANT_SKU"],
  [{ target: ["products_store_sku_key"] }, "DUPLICATE_PRODUCT_SKU"],
  [{ target: ["stores_slug_key"] }, "DUPLICATE_STORE_SLUG"],
  [{ target: ["phone_normalized"], modelName: "Merchant" }, "DUPLICATE_MERCHANT_PHONE"],
  [{ target: ["phone_normalized"], modelName: "Customer" }, "DUPLICATE_CUSTOMER_PHONE"],
  [{ target: ["plan_upgrade_requests_pending"] }, "DUPLICATE_UPGRADE_REQUEST"],
  // what PostgreSQL answers through Prisma: the columns, and the model beside them (ق-546)
  [{ modelName: "ProductCategory", target: ["store_id", "normalized_name"] }, "DUPLICATE_CATEGORY"],
  [{ modelName: "Coupon", target: ["store_id", "code_normalized"] }, "DUPLICATE_COUPON_CODE"],
  [{ modelName: "ProductVariant", target: ["store_id", "sku"] }, "DUPLICATE_VARIANT_SKU"],
  [{ modelName: "Product", target: ["store_id", "sku"] }, "DUPLICATE_PRODUCT_SKU"],
  [{ modelName: "Store", target: ["slug"] }, "DUPLICATE_STORE_SLUG"],
  [{ modelName: "PlanUpgradeRequest", target: ["merchant_id"] }, "DUPLICATE_UPGRADE_REQUEST"],
  [{ modelName: "OrderTag", target: ["order_id", "tag_normalized"] }, "ORDER_TAGS_CONFLICT"],
  // another column of the same record is not its name or its code
  [{ modelName: "Product", target: ["store_id", "pin_position"] }, "DUPLICATE_IDENTITY"],
  [{ target: ["something_else"] }, "DUPLICATE_IDENTITY"],
]) {
  const [status, got] = answer(known("P2002", meta));
  assert.equal(status, 409, JSON.stringify(meta));
  assert.equal(got, code, JSON.stringify(meta));
}

// the category tree's trigger: too deep, or a cycle
const check = (text) => Object.assign(new Error(text), { code: "23514" });
assert.deepEqual(answer(check("product_categories: would exceed depth")), [
  422,
  "CATEGORY_DEPTH_EXCEEDED",
  true,
]);
assert.deepEqual(answer(check("product_categories: parent chain")), [
  422,
  "INVALID_CATEGORY_PARENT",
  true,
]);
const broken = classifyError(check("deleted implies inactive"), at());
assert.equal(broken.status, 500, "any other broken check is the server's fault, and says so");

// a foreign key still referenced: refused in words, never a 500
assert.deepEqual(answer(known("P2003", { constraint: "no_rule_for_this" })), [
  409,
  "RESOURCE_REFERENCED",
  true,
]);

// a body the parser refused
assert.deepEqual(answer(Object.assign(new Error("x"), { type: "entity.parse.failed" })), [
  400,
  "INVALID_JSON_BODY",
  true,
]);
assert.deepEqual(answer(Object.assign(new Error("x"), { type: "entity.too.large" })), [
  413,
  "REQUEST_BODY_TOO_LARGE",
  true,
]);

// an address or a value that does not decode, and any other library's refusal of the request
const undecodable = (() => {
  try {
    return decodeURIComponent("%E0%A4%A");
  } catch (error) {
    return error;
  }
})();
assert.deepEqual(answer(undecodable), [400, "MALFORMED_REQUEST", true]);
assert.deepEqual(answer(Object.assign(new Error("Failed to decode"), { status: 400 })), [
  400,
  "MALFORMED_REQUEST",
  true,
]);
assert.equal(classifyError(Object.assign(new Error("x"), { status: 415 }), at()).status, 415);
assert.equal(answer(Object.assign(new Error("x"), { status: 503 }))[2], false, "a 5xx is ours");

// a malformed id the database would not cast, and a lost race
assert.equal(classifyError(known("P2023"), at()).status, 400);
assert.deepEqual(answer(known("P2034")), [503, "TRANSACTION_CONTENTION", true]);

// anything else is the server's, unmapped
const unknown = classifyError(new Error("boom"), at());
assert.deepEqual(
  [unknown.status, unknown.error.code, unknown.mapped],
  [500, "INTERNAL_ERROR", false]
);

// which refusals an alert counts as security events
assert.equal(isSecurityRefusal(429, "RATE_LIMITED"), true);
assert.equal(isSecurityRefusal(422, "OTP_INVALID"), true);
assert.equal(isSecurityRefusal(422, "INVALID_PHONE"), false);
assert.equal(isSecurityRefusal(403, "CSRF_ORIGIN_DENIED"), true);
assert.equal(isSecurityRefusal(404, "STORE_NOT_FOUND"), false);

console.log(JSON.stringify({ suite: "error-mapping", status: "passed" }));
