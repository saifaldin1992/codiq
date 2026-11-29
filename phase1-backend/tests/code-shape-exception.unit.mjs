/**
 * Review batch 15 — the line limit's one written exception, and what it does not excuse.
 *
 * A line over 100 characters is excused only when its length is ONE string the formatter
 * cannot break (a message, a class list, a request path, a URL). This holds both sides: what is
 * excused, and what still counts — code, a concatenation, and every comment.
 */
import assert from "node:assert/strict";

const { unbreakable } = await import("../../tools/line-exception.mjs");

const EXCUSED = [
  `      message: "${"رسالة طويلة ".repeat(9)}",`,
  `        <div className="rounded-[26px] border border-[var(--codiq-surface)] bg-[var(--codiq-surface)] p-7 shadow">`,
  `      className={\`rounded-full px-3 py-1.5 text-xs font-bold transition-colors \${active ? "bg-a" : "bg-b"}\`}`,
  `      \`/api/merchant/stores/\${encodeURIComponent(storeSlug)}/customers/\${encodeURIComponent(customer.id)}\`,`,
  `  // https://example.com/a/very/long/path/that/goes/on/and/on/and/on/to/make/the/line/longer/than/a/hundred`,
];
const COUNTED = [
  `      const total = order.subtotalIqd + order.deliveryFeeIqd - order.loyaltyDiscountIqd - order.platformDiscountIqd;`,
  `      message: "${"رسالة ".repeat(8)}" + "${"ثانية ".repeat(8)}",`,
  `  // ${"a comment can always wrap, so a long one still counts against the limit ".repeat(2)}`,
  `  /** ${"a one-line doc comment is a comment, and wraps into a block ".repeat(2)} */`,
];
for (const line of EXCUSED) {
  assert.ok(line.length > 100, `the example is long: ${line.length}`);
  assert.equal(unbreakable(line), true, `excused: ${line.trim().slice(0, 60)}`);
}
for (const line of COUNTED) {
  assert.ok(line.length > 100, `the example is long: ${line.length}`);
  assert.equal(unbreakable(line), false, `still counts: ${line.trim().slice(0, 60)}`);
}

console.log(JSON.stringify({ suite: "code-shape-exception", status: "passed" }));
