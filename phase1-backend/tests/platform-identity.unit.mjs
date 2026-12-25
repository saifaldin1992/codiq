/**
 * ق-508 — the rules of Codiq's own look: the default writes nothing, a colour whose words cannot
 * be read is named and mended, and every colour derived from a choice reads by day and by night.
 */
import assert from "node:assert/strict";
import { contrastOf } from "../../shared/storefront/theme.ts";
import {
  DEFAULT_LOOK,
  identityStylesheet,
  identityVariables,
  readableColours,
  unreadableColours,
} from "../../shared/platform/identity.ts";

assert.equal(identityStylesheet(DEFAULT_LOOK), "", "the brand guide's own look writes nothing");
assert.deepEqual(unreadableColours(DEFAULT_LOOK), [], "and it reads");

const pale = { accent: "#ffe600", live: "#0b3d1e" };
assert.deepEqual(unreadableColours(pale), ["accent", "live"], "both are named");
assert.deepEqual(unreadableColours(readableColours(pale)), [], "the mended pair reads");
const fine = { accent: "#0f766e", live: "#3df08f" };
assert.deepEqual(readableColours(fine), fine, "a pair that reads is left alone");

const NIGHT_CARD = "#121a3b";
const problems = [];
for (let red = 0; red < 256; red += 51)
  for (let green = 0; green < 256; green += 51)
    for (let blue = 0; blue < 256; blue += 51) {
      const hex = (v) => v.toString(16).padStart(2, "0");
      const picked = { accent: `#${hex(red)}${hex(green)}${hex(blue)}`, live: "#12c76a" };
      const { accent } = readableColours(picked);
      if (unreadableColours({ ...picked, accent }).length) problems.push(`${picked.accent}: mend`);
      const look = { ...DEFAULT_LOOK, accent };
      const day = identityVariables(look, "day", true);
      const night = identityVariables(look, "night", true);
      const pairs = {
        "day, white on the button": ["#ffffff", day["--codiq-accent-fill"]],
        "day, white on the pressed button": ["#ffffff", day["--codiq-accent-hover-fill"]],
        "day, words on the tint": [day["--codiq-accent-on-soft"], day["--codiq-accent-soft"]],
        "day, a heading": [day["--codiq-accent-strong"], "#ffffff"],
        "night, white on the button": ["#ffffff", night["--codiq-accent-fill"]],
        "night, a link on a card": [night["--codiq-accent"], NIGHT_CARD],
        "night, words on the tint": [night["--codiq-accent-on-soft"], night["--codiq-accent-soft"]],
        "night, white on the phone's bar": ["#ffffff", night["--codiq-phone-head"]],
      };
      for (const [name, [words, ground]] of Object.entries(pairs))
        if (contrastOf(words, ground) < 4.5) problems.push(`${picked.accent}: ${name}`);
    }
assert.deepEqual(problems, [], "every colour an owner can pick gives screens that read");

const css = identityStylesheet({ ...DEFAULT_LOOK, accent: "#0f766e", buttons: "square" });
assert.equal(css.split("html:root").length - 1, 2, "one block by day, one by night");
assert.equal(css.split(":not(.store-colours)").length - 1, 2, "neither reaches a store's page");
assert.ok(!css.includes("--font-sans"), "a choice left at the default is not written");
console.log(JSON.stringify({ suite: "platform-identity", status: "passed" }));
