/**
 * ق-163 — every field the checkout call ACCEPTS must actually be SENT.
 *
 * ============================================================================
 * THE DEFECT THIS EXISTS TO PREVENT — it was live, and it was silent
 * ============================================================================
 *
 * A shopper redeemed loyalty points. The summary showed the discount. He
 * pressed «تأكيد الطلب» — and the order was created at the full price.
 *
 * The chain had four links and three of them were correct (names as they were then):
 *
 *   1. `StorefrontCheckoutPage.tsx` passed `loyaltyPoints` to the call.
 *   2. `storefront-api.ts` DECLARED `loyaltyPoints` in the parameter type…
 *      …and then built the request body by naming six fields by hand,
 *      `loyaltyPoints` not among them.
 *   3. `storefront.service.ts` read `input.loyaltyPoints` — and got nothing.
 *   4. The order was written without the redemption.
 *
 * WHY NOTHING CAUGHT IT. TypeScript checks that the caller MAY pass the field;
 * it has no opinion about whether the callee then uses it. The server tests
 * posted their own JSON bodies directly, so they exercised a payload the
 * client never sends. Every layer was individually correct and the product was
 * broken — the same shape as ق-160 (the phone) and ق-162 (the governorate).
 *
 * ============================================================================
 * HOW IT IS HELD
 * ============================================================================
 *
 * The trap was a hand-written key list beside a typed parameter: the two are compared by nobody,
 * and the drift is a MISSING line. So this guard reads the fields each order call declares, then
 * makes the call with every one of them filled, and looks at what would leave the browser. The
 * next field added to an order is held to the same without a word here.
 *
 * Run: pnpm checkout:payload
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const file = fileURLToPath(new URL("../../client/src/lib/checkout-api.ts", import.meta.url));
const text = readFileSync(file, "utf8");
const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);

// ── what each call SAYS it accepts ───────────────────────────────────────────
const aliases = new Map(
  source.statements.filter(ts.isTypeAliasDeclaration).map((alias) => [alias.name.text, alias.type])
);
/** The field names of a type written here: a literal, an alias of one, or some of them joined. */
function fieldsOf(type) {
  if (ts.isIntersectionTypeNode(type)) return type.types.flatMap(fieldsOf);
  if (ts.isTypeLiteralNode(type)) return type.members.map((member) => member.name.getText(source));
  const alias = ts.isTypeReferenceNode(type) && aliases.get(type.typeName.getText(source));
  assert.ok(alias, `cannot read the fields of «${type.getText(source)}»`);
  return fieldsOf(alias);
}
const calls = new Map();
for (const statement of source.statements.filter(ts.isVariableStatement))
  for (const { name, initializer } of statement.declarationList.declarations) {
    const body = initializer?.parameters?.find((param) => param.name.getText(source) === "body");
    if (body) calls.set(name.text, fieldsOf(body.type));
  }
assert.deepEqual([...calls.keys()].sort(), ["placeGuestOrder", "placeOrder"], "the two doors");
assert.ok(
  calls.get("placeOrder").includes("loyaltyPoints"),
  "the call must still declare loyaltyPoints — it is the field this guard was born for"
);

// ── what each call actually SENDS ────────────────────────────────────────────
const { outputText } = ts.transpileModule(text, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
let request;
const api = {
  storefrontRequest: (url, init) => (request = { url, ...init }),
  adConsentHeader: () => ({}), // ق-570: a header, not a field
};
const exported = {};
vm.runInNewContext(outputText, { exports: exported, require: () => api, encodeURIComponent });

const summary = {};
for (const [call, declared] of calls) {
  exported[call]("shop", Object.fromEntries(declared.map((field) => [field, `<${field}>`])));
  const sent = { ...JSON.parse(request.body) };
  assert.equal(request.headers["Idempotency-Key"], "<idempotencyKey>", `${call}: the key`);
  const missing = declared.filter(
    (field) => field !== "idempotencyKey" && sent[field] !== `<${field}>`
  );
  assert.deepEqual(
    missing,
    [],
    `${call} declares ${missing.join(", ")} and never sends ${missing.length === 1 ? "it" : "them"}. ` +
      `TypeScript does not see it, nor does a server test that posts its own body — the customer ` +
      `sees the effect on screen and the order is written without it.`
  );
  summary[call] = declared;
}

console.log(JSON.stringify({ suite: "checkout-payload", status: "passed", summary }, null, 2));
