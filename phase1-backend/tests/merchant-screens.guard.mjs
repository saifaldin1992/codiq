/**
 * ق-407, ق-486 — the menu and the screens hold each other, for the merchant and for the owner:
 *   1. every place in the menu opens a built screen;
 *   2. every built screen has one place, never two, or is named below with where it opens from;
 *   3. what is not built is on «شنو الجاي» alone, and no other place opens that page;
 *   4. an older address leads to a page that is there, and has no screen or place of its own;
 *   5. a screen under /orders/ is named in ORDER_SCREENS, or its name is read as an order's id;
 *   6. ق-499: every merchant screen has its explanation (steps, and at least one question with its
 *      answer), and a «name» written in one is a name the screens really carry.
 *
 * Run: pnpm screens:guard
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";

// The menus carry the icons their rows draw, and those read a drawing file: here it is a name.
registerHooks({
  load: (url, context, next) =>
    url.split("?")[0].endsWith(".svg")
      ? { format: "module", shortCircuit: true, source: `export default ${JSON.stringify(url)};` }
      : next(url, context),
});
const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
const load = (file) => import(new URL(`../../client/src/${file}`, import.meta.url).href);
const { merchantMenu, merchantHome, merchantTill } = await load("config/merchant-nav.ts");
const { merchantMoved, merchantRoadmap } = await load("config/merchant-coming.ts");
const { ownerMenu, ownerHome, ownerMoved, ownerRoadmap } = await load("config/owner-nav.ts");
const { placeOf, tabsAt } = await load("dashboard/menu-places.ts");

const keysOf = (text, base) =>
  [...text.matchAll(/^ {2}(?:"([^"]+)"|\[(\w+)\]):/gm)]
    .map((match) => match[1] ?? { ownerRoadmap, merchantRoadmap }[match[2]])
    .filter((path) => path?.startsWith(base));
const comparedIn = (text, base) =>
  [...text.matchAll(/ocation === "([^"]+)"/g)]
    .map((match) => match[1])
    .filter((path) => path.startsWith(base));

const merchantTable = read("client/src/dashboard/merchant-screens.tsx");
const merchantShell = read("client/src/pages/MerchantDashboard.tsx");
const ownerShell = read("client/src/pages/OwnerDashboard.tsx");
/** The order list's own addresses: the workspace opens each with its view. */
const listsIn = (shell, base) => {
  const views = shell.slice(shell.indexOf("const orderFilters"), shell.indexOf("const orderMode"));
  const names = [...views.matchAll(/^ {4}(?:"([^"]*)"|(\w+)): \{/gm)].map((m) => m[1] ?? m[2]);
  return names.map((name) => `${base}/orders${name ? `/${name}` : ""}`);
};

const dashboards = [
  {
    who: "merchant",
    menu: merchantMenu,
    moved: merchantMoved,
    roadmap: merchantRoadmap,
    screens: keysOf(merchantTable, merchantHome),
    lists: listsIn(merchantShell, merchantHome),
    elsewhere: { [merchantTill]: "the till stands outside the dashboard's frame" },
  },
  {
    who: "owner",
    menu: ownerMenu,
    moved: ownerMoved,
    roadmap: ownerRoadmap,
    screens: [
      ...keysOf(read("client/src/pages/owner-screens.ts"), ownerHome),
      ...comparedIn(ownerShell, `${ownerHome}/`),
    ],
    lists: listsIn(ownerShell, ownerHome),
    elsewhere: {},
  },
];

const twice = (list) => list.filter((one, at) => list.indexOf(one) !== at);
const summary = {};
for (const { who, menu, moved, roadmap, screens, lists, elsewhere } of dashboards) {
  assert.ok(screens.length > 20 && lists.length > 5, `${who}: the screens were read`);
  const groups = [...menu.groups, menu.aside];
  const places = [
    menu.home.path,
    ...groups.flatMap((group) => [
      ...(group.path ? [group.path] : []),
      ...group.entries.flatMap((entry) => [entry, ...(entry.views ?? [])].map((view) => view.path)),
    ]),
  ];
  const built = new Set([menu.home.path, ...screens, ...lists, ...Object.keys(elsewhere)]);
  assert.deepEqual(twice(places), [], `${who}: a screen has one place in the menu`);
  assert.deepEqual(
    places.filter((path) => !built.has(path)),
    [],
    `${who}: these places open no screen — add the screen, or list the name on «شنو الجاي»`
  );
  assert.deepEqual(
    screens.filter((path) => !places.includes(path)),
    [],
    `${who}: these screens have no place — add each to the menu (or to its \`aside\`)`
  );
  for (const [old, now] of Object.entries(moved)) {
    assert.ok(built.has(now), `${who}: ${old} leads to ${now}, which opens no screen`);
    assert.ok(!built.has(old), `${who}: ${old} moved, and still has a screen of its own`);
    assert.ok(!places.includes(old), `${who}: ${old} moved, and the menu still names it`);
  }
  // Two taps at the most: its group, then its place or the tab beside it.
  for (const group of menu.groups)
    for (const entry of group.entries)
      for (const view of entry.views ?? []) {
        const tabs = tabsAt(menu, entry.path).map((tab) => tab.path);
        assert.ok(tabs.includes(view.path), `${who}: ${view.path} is a tab on ${entry.path}`);
        assert.equal(placeOf(groups, view.path)?.entry, entry, `${who}: …and lights its entry`);
      }
  assert.ok(built.has(roadmap), `${who}: «شنو الجاي» is a page`);
  summary[who] = { groups: menu.groups.length, places: places.length, screens: screens.length };
}
assert.equal(
  placeOf(merchantMenu.groups, `${merchantHome}/orders/7`)?.entry.word,
  "menu.allOrders"
);
assert.equal(
  placeOf(merchantMenu.groups, `${merchantHome}/ordersX`),
  null,
  "a name is a whole one"
);

// ق-407: twelve sections and home for the merchant, nine and home for the owner.
assert.deepEqual([summary.merchant.groups, summary.owner.groups], [12, 9]);

const named = /export const ORDER_SCREENS = new Set\(\[([^\]]*)\]\)/.exec(merchantTable);
assert.ok(named, "merchant-screens.tsx names the order sub-screens in ORDER_SCREENS");
const orderScreens = new Set([...named[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]));
assert.deepEqual(
  dashboards[0].screens
    .filter((path) => path.startsWith(`${merchantHome}/orders/`))
    .filter((path) => !orderScreens.has(path.slice(`${merchantHome}/orders/`.length))),
  [],
  "screens under /orders/ that the order workspace would read as an order id — add them to ORDER_SCREENS"
);

// 6. «ساعدني»: the words are read as the panel reads them, by the id it asks for.
const { helpId } = await load("components/help/help-of.ts");
const words = {};
for (const file of ["ar-help-orders", "ar-help-products", "ar-help-money", "ar-help-store"])
  Object.assign(words, ...Object.values(await load(`i18n/${file}.ts`)));
const { screens, lists } = dashboards[0];
const explained = new Set([
  helpId(`${merchantHome}/orders/7`, { kind: "detail" }),
  ...lists.map((path) => helpId(path, { kind: "list" })),
  ...[merchantHome, ...screens].map((path) => helpId(path, null)),
]);
const has = (id, ...keys) => keys.every((key) => words[`guide.${id}.${key}`]?.trim());
assert.deepEqual(
  [...explained].filter((id) => !has(id, "1", "q1", "a1")),
  [],
  "these screens have no explanation — write its steps and a question in i18n/ar-help-*.ts"
);
const written = new Set(Object.keys(words).map((key) => key.split(".")[1]));
assert.deepEqual(
  [...written].filter((id) => !explained.has(id)),
  [],
  "these explanations open from no screen"
);
assert.deepEqual(
  Object.keys(words).filter((key) => /\.q\d$/.test(key) && !words[key.replace(".q", ".a")]),
  [],
  "a question without its answer"
);
const bare = (text) => text.replace(/[\u064b-\u0652]/g, "");
const sources = ["client/src", "shared", "phase1-backend/src/services"].flatMap((root) =>
  readdirSync(new URL(`../../${root}`, import.meta.url), { recursive: true })
    .filter((file) => /\.tsx?$/.test(file) && !file.includes("ar-help"))
    .map((file) => read(`${root}/${file}`))
);
const shown = bare(sources.join("\n"));
/** The folder's name in a mail reader, not on any screen of ours. */
const NOT_OURS = ["الرسائل غير المرغوبة"];
assert.deepEqual(
  Object.entries(words).flatMap(([key, text]) =>
    [...text.matchAll(/«([^»]+)»/g)]
      .map((match) => match[1])
      .filter((name) => !NOT_OURS.includes(name) && !shown.includes(bare(name)))
      .map((name) => `${key}: «${name}»`)
  ),
  [],
  "an explanation names a button or a page that no screen carries"
);
summary.explained = explained.size;
console.log(JSON.stringify({ suite: "merchant-screens", status: "passed", summary }));
