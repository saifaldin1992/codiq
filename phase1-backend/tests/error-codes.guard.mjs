/**
 * Review batch 14 — one error code, one meaning.
 *
 * A client and a translator branch on the CODE (the messages are Arabic and translated by
 * code), so a code that means two things makes both show the wrong words for one of them. The
 * catalogue the API document gathers from every throw site (`x-codiq-error-catalogue`) is
 * read here: a code answered with more than one status is the sign to look for. Each one that
 * is the same meaning in two places says so below, with why; a new one fails.
 *
 * Found when this was written: PLATFORM_COUPON_NOT_HELD meant both «this coupon is not in
 * your coupons» (404) and «market coupons are for market accounts only» (422). The second is
 * PLATFORM_COUPON_ACCOUNT_ONLY now.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const catalogue = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/openapi.json"), "utf8"))[
  "x-codiq-error-catalogue"
];

/** The same meaning answered from two places, and why the statuses differ. */
const SAME_MEANING = new Map([
  // «not found», the house convention (ARCHITECTURE.md §2): 404 for the row the URL names,
  // 422 for a row the request BODY names (the request is wrong, not the address).
  ["STORE_NOT_FOUND", "404 the URL's store; 422 a store a list in the body names"],
  ["PRODUCT_NOT_FOUND", "404 the URL's product; 422 products a home section's body names"],
  ["HELP_SECTION_NOT_FOUND", "404 the section the URL names; 422 the section an article names"],
  // a malformed field: 400 where the auth and partner routes parse by hand, 422 in a service
  ["INVALID_FULL_NAME", "400 at registration's hand parser; 422 at guest checkout"],
  ["INVALID_PHONE", "400 at the identity parser; 422 in the help contact form"],
  ["INVALID_ORDER_NOTE", "400 at the status change's parser; 422 at checkout and order notes"],
  ["PARTNER_BODY_INVALID", "400 an unreadable body; 422 a readable one missing fields"],
  // a state conflict found before the write (422) or by the write itself (409)
  ["PRESCRIPTION_ALREADY_SUBMITTED", "422 the check before; 409 the race the check lost"],
  ["COUPON_EXHAUSTED", "422 a store coupon at checkout; 409 a market coupon claimed"],
]);

const multi = Object.entries(catalogue)
  .filter(([, entry]) => entry.statuses.length > 1)
  .map(([code]) => code);
assert.ok(Object.keys(catalogue).length > 300, "the document carries the catalogue");

const unexplained = multi.filter((code) => !SAME_MEANING.has(code));
assert.deepEqual(
  unexplained,
  [],
  `Codes answered with more than one status — one code, two meanings? Split it, or list it ` +
    `with why:\n  ${unexplained.map((code) => `${code} ${catalogue[code].statuses}`).join("\n  ")}`
);
const stale = [...SAME_MEANING.keys()].filter((code) => !multi.includes(code));
assert.deepEqual(stale, [], `Listed but now answered with one status (drop the line): ${stale}`);

console.log(
  JSON.stringify({ suite: "error-codes", status: "passed", codes: Object.keys(catalogue).length })
);
