/**
 * ق-375 — a tap that comes before the page knows who he is.
 *
 * The market reads the session after the page is on screen. Until the answer comes the shopper
 * is «loading», and eight buttons read that as «signed out»: a signed-in customer who tapped
 * quickly was sent to the sign-in page and his tap was lost. The hearts had a second race: the
 * saved-or-not answer, asked for before the tap and arriving after it, put the heart back.
 *
 * Run: pnpm market-early-tap:unit
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const market = new URL("../../client/src/market/", import.meta.url);
const pending = [];
globalThis.fetch = (url, init) =>
  new Promise((resolve) =>
    pending.push({
      url: String(url),
      method: init?.method ?? "GET",
      answer: (status, body) => resolve(new Response(JSON.stringify(body), { status })),
    })
  );
const take = (part) => {
  const index = pending.findIndex((call) => call.url.includes(part));
  assert.ok(index >= 0, `a request to ${part} is waiting (${pending.map((c) => c.url)})`);
  return pending.splice(index, 1)[0];
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const { loadShopper, shopperOrSignIn, setShopper } =
  await import("../../client/src/market/market-shopper.ts");
const visited = [];
const navigate = (path) => visited.push(path);

// Tapped while the session is still being read: it waits, then goes on as him.
void loadShopper();
let answer = "waiting";
void shopperOrSignIn(navigate).then((yes) => (answer = yes));
await settle();
assert.equal(answer, "waiting", "the tap waits for the session");
assert.deepEqual(visited, [], "and nobody is sent away meanwhile");
take("/api/market/me").answer(200, { shopper: { id: "a" } });
await settle();
assert.equal(answer, true, "he is signed in, so the tap goes on");
assert.deepEqual(visited, []);

// Nobody is signed in: the door, as before.
setShopper(null);
assert.equal(await shopperOrSignIn(navigate), false);
assert.deepEqual(visited, ["/account"]);

// The late answer about the hearts does not undo a tap made after it was asked.
const { askFor, flagNow, toggleFollow } =
  await import("../../client/src/market/market-favourites.ts");
setShopper({ id: "a" });
askFor("stores", "s1");
askFor("stores", "s2");
await new Promise((resolve) => setTimeout(resolve, 60));
const flags = take("/favourites/flags");
void toggleFollow("s1", true);
flags.answer(200, { products: [], stores: ["s2"] });
await settle();
await settle();
assert.equal(flagNow("stores", "s1"), true, "his tap stands");
assert.equal(flagNow("stores", "s2"), true, "the rest of the answer is used");

// No screen reads «not known yet» as «signed out» on a tap.
const files = readdirSync(market, { recursive: true }).filter((file) => /\.tsx?$/.test(file));
assert.ok(files.length > 40, "the market's files are found");
const lost = ['if (!shopper) { navigate("/account")', 'if (!shopper) return navigate("/account")'];
const early = files.filter((file) => {
  const code = readFileSync(new URL(file, market), "utf8").replace(/\s+/g, " ");
  return lost.some((words) => code.includes(words));
});
assert.deepEqual(early, [], "taps ask shopperOrSignIn(navigate), which waits for the session");

console.log(JSON.stringify({ suite: "market-early-tap", status: "passed", files: files.length }));
process.exit(0);
