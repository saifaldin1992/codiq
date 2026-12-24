/**
 * ق-501 — a store link written from the store's name: a letter for a letter, always one the
 * registration takes, and nothing when the name holds no letter to write.
 *
 * Run: pnpm store-link-name:test
 */
import assert from "node:assert/strict";
import { STORE_SLUG_PATTERN } from "../../shared/stores/slug.ts";
import { slugFromName } from "../../shared/stores/slug-from-name.ts";

for (const [name, link] of [
  ["Nesma Shop", "nesma-shop"],
  ["نسمة", "nasma"],
  ["بغداد", "baghdad"],
  ["دار السلام", "dar-alsalam"],
  ["عطور الورد", "ator-alward"],
  ["ياسمين", "yasmin"],
])
  assert.equal(slugFromName(name), link, name);

const names = [
  "چرخ",
  "گوڵ",
  "متجر ٧",
  "أبو علي",
  "إكسسوارات سارة",
  "  --  نون  --  ",
  "ا",
  "متجر الأناقة والجمال للملابس والأحذية والحقائب والإكسسوارات النسائية في بغداد والبصرة",
  "Café & Co.",
];
for (const name of names) assert.match(slugFromName(name), STORE_SLUG_PATTERN, name);
for (const name of ["", "   ", "!!", "🌹"]) assert.equal(slugFromName(name), "", `«${name}»`);

console.log("store link from its name: all checks passed");
