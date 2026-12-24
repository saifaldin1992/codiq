/**
 * ق-484 in a real browser: a shopper on a phone and a store at its desk, writing to each other.
 *
 *   · both press send in the same second: both screens hold both messages, in one order;
 *   · a conversation opens on its last message, with the hour on each and a line for each day;
 *     older ones come above without moving what he reads; one that comes while he reads further
 *     up is said, and a press takes him to it;
 *   · a message whose answer was lost is there once; one that never left stays in the box;
 *   · deleting asks first; a saved reply is added after what was typed;
 *   · the store's list, the team's room and a page that did not load come by themselves;
 *   · a storefront customer's visit begins nothing: the conversation begins when he asks.
 *
 * Needs `pnpm build` first and a migrated test database.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { phoneBrowser, signInMerchantOnPage } from "./helpers/browser-session.mjs";
import { killTree } from "./helpers/child-process.mjs";
import { merchantWithListedStore } from "./helpers/market-store.mjs";
import { signInThroughUi } from "./helpers/market-shopper.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `talk${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3375, dbUrl });
const PASSWORD = "Conversation!2026";
const SHOTS = process.env.SHOTS;
const HOUR = 3_600_000;
const summary = {};

let browser;
let store;
try {
  await waitUntilUp(`${base}/api/health`);
  await prisma.storefrontRateLimit.deleteMany({ where: { scope: { startsWith: "message" } } });
  const merchant = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96477${digits}3`.slice(0, 14),
    password: PASSWORD,
  });
  store = merchant.store;
  const opened = await phoneBrowser();
  browser = opened.browser;
  const phone = await opened.phone("shopper");
  await phone.goto(`${base}/market/account`);
  await signInThroughUi(phone, prisma, `078${digits}4`.slice(0, 11));
  await phone.getByTestId("market-account-name").waitFor();
  const begun = await phone.context().request.fetch(`${base}/api/market/messages`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    data: { storeSlug: store.slug },
  });
  assert.equal(begun.status(), 201, await begun.text());
  const { id } = (await begun.json()).conversation;
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const desk = await desktop.newPage();
  desk.on("pageerror", (error) => opened.errors.push(`store: ${error}`));
  await signInMerchantOnPage(desk, base, merchant.email, PASSWORD);
  const inbox = `${base}/merchant/stores/${store.slug}/dashboard/orders/messages`;

  const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);
  const type = (page, text) => page.getByTestId("message-input").fill(text);
  const press = (page) => page.getByTestId("message-send").click();
  /** The page asks again when the person comes back to it, without the fifteen seconds. */
  const comeBack = (page) =>
    page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const has = (page, text) => page.getByText(text, { exact: true }).first().waitFor();
  const emptied = (page) =>
    page.waitForFunction(
      () => document.querySelector('[data-testid="message-input"]').value === ""
    );
  const thread = `**/api/market/messages/${id}*`;

  // ── the same second ────────────────────────────────────────────────────────
  await phone.goto(`${base}/market/messages/${id}`);
  await desk.goto(`${inbox}?c=${id}`);
  await phone.getByTestId("message-thread").waitFor();
  await desk.getByTestId("message-thread").waitFor();
  const said = [];
  for (const round of ["الأولى", "الثانية", "الثالثة"]) {
    const [his, ours] = [`من الزبون، ${round}`, `من المتجر، ${round}`];
    await Promise.all([type(phone, his), type(desk, ours)]);
    await Promise.all([press(phone), press(desk)]);
    await Promise.all([has(phone, his), has(desk, ours)]);
    await Promise.all([emptied(phone), emptied(desk)]);
    said.push(his, ours);
  }
  // Both by themselves: each page asks every fifteen seconds.
  for (const text of said) await Promise.all([has(phone, text), has(desk, text)]);
  const order = (page) =>
    page.getByTestId("message-thread").evaluate((root, wanted) => {
      const lines = root.innerText.split("\n").map((line) => line.trim());
      return lines.filter((line) => wanted.includes(line));
    }, said);
  assert.equal((await order(phone)).length, said.length, "each once");
  assert.deepEqual(await order(phone), await order(desk), "one order for both");
  summary.sameSecond = true;

  // ── a long conversation ────────────────────────────────────────────────────
  const start = Date.now() - 48 * HOUR;
  await prisma.conversationMessage.createMany({
    data: Array.from({ length: 150 }, (_, at) => ({
      conversationId: id,
      authorKind: at % 2 ? "shopper" : "merchant",
      authorId: randomUUID(),
      body: `رسالة قديمة رقم ${at + 1}`,
      createdAt: new Date(start + at * 60_000),
    })),
  });
  await phone.reload();
  await has(phone, said.at(-1));
  const box = phone.getByTestId("thread-messages");
  const fromEnd = () => box.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
  assert.ok((await fromEnd()) < 3, "it opens on the last message");
  assert.match(await box.locator("time").last().innerText(), /^[٠-٩]{1,2}:[٠-٩]{2} [صم]$/);
  await shot(phone, "phone-thread");
  await shot(desk, "desk-thread");

  const older = box.getByRole("button", { name: "رسائل أقدم" });
  const top = () =>
    box.evaluate((el) => {
      const first = [...el.querySelectorAll("li")].find(
        (li) => li.getBoundingClientRect().bottom > el.getBoundingClientRect().top + 60
      );
      return { text: first.innerText, at: Math.round(first.getBoundingClientRect().top) };
    });
  await box.evaluate((el) => (el.scrollTop = 0));
  await phone.context().setOffline(true);
  await older.click();
  await phone.getByTestId("message-error").waitFor();
  await phone.context().setOffline(false);
  const reading = await top();
  await older.click();
  await box.getByText("رسالة قديمة رقم 1", { exact: true }).waitFor({ state: "attached" });
  const still = await top();
  assert.equal(await phone.getByTestId("message-error").count(), 0);
  assert.ok(still.text.includes(reading.text.split("\n").at(-1)), "he reads what he was reading");
  assert.ok(Math.abs(still.at - reading.at) <= 40, `${still.at} from ${reading.at}`);
  assert.equal(await older.count(), 0, "there is nothing older");
  summary.longThread = true;

  await type(desk, "وصلت البضاعة الجديدة.");
  await press(desk);
  await has(desk, "وصلت البضاعة الجديدة.");
  await comeBack(phone);
  const below = phone.getByTestId("thread-new-below");
  await below.waitFor();
  assert.ok((await fromEnd()) > 300, "he is left where he reads");
  await shot(phone, "phone-new-below");
  await below.click();
  await below.waitFor({ state: "detached" });
  assert.ok((await fromEnd()) < 3);
  summary.newBelow = true;

  // ── an answer that was lost, and a message that never left ─────────────────
  const lose = async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    return route.abort();
  };
  await phone.route(thread, lose);
  await type(phone, "كم سعر التوصيل؟");
  await press(phone);
  await emptied(phone);
  await phone.unroute(thread, lose);
  assert.equal(await phone.getByTestId("message-error").count(), 0, "it was written: no failure");
  assert.equal(await box.getByText("كم سعر التوصيل؟", { exact: true }).count(), 1);
  await phone.context().setOffline(true);
  await type(phone, "وهل يصل غداً؟");
  await press(phone);
  await phone.getByTestId("message-error").waitFor();
  assert.equal(await phone.getByTestId("message-input").inputValue(), "وهل يصل غداً؟");
  await phone.context().setOffline(false);
  await press(phone);
  await box.getByText("وهل يصل غداً؟", { exact: true }).waitFor();
  assert.equal(await phone.getByTestId("message-error").count(), 0);
  summary.lostAnswer = true;

  // ── deleting asks; a saved reply is added after what was typed ─────────────
  const deleted = box.getByText("حُذفت هذه الرسالة", { exact: true });
  const dialog = phone.getByRole("alertdialog").or(phone.getByRole("dialog"));
  await phone.getByTestId("message-delete").last().click();
  await dialog.getByRole("button", { name: "إلغاء" }).click();
  await dialog.waitFor({ state: "detached" });
  assert.equal(await deleted.count(), 0);
  await phone.getByTestId("message-delete").last().click();
  await dialog.getByRole("button", { name: "احذف الرسالة" }).click();
  await deleted.waitFor();
  summary.deleteAsks = true;

  await prisma.storeSavedReply.create({
    data: { storeId: store.id, title: "التوصيل", body: "التوصيل ٣٬٠٠٠ د.ع." },
  });
  await desk.reload();
  await desk.getByTestId("message-thread").waitFor();
  await type(desk, "أهلاً بك،");
  await desk.getByTestId("message-saved-reply").selectOption({ label: "التوصيل" });
  assert.equal(
    await desk.getByTestId("message-input").inputValue(),
    "أهلاً بك،\nالتوصيل ٣٬٠٠٠ د.ع."
  );
  await press(desk);
  await emptied(desk);
  summary.savedReplyAdded = true;

  // ── the store's list comes by itself ───────────────────────────────────────
  await desk.getByRole("button", { name: "كلّ الرسائل" }).click();
  await desk.getByText("لا محادثات هنا.").waitFor(); // nothing waits for the store
  await type(phone, "شكراً، سأطلب الآن.");
  await press(phone);
  const row = desk.getByTestId("store-conversation");
  await row.getByText("شكراً، سأطلب الآن.").waitFor({ timeout: 20_000 });
  await desk.getByTestId("store-conversation-unread").waitFor();
  await shot(desk, "desk-inbox");
  summary.listByItself = true;

  // ── a page that did not load ───────────────────────────────────────────────
  const cut = (route) => route.abort();
  await phone.route(thread, cut);
  await phone.reload();
  await phone.getByTestId("message-error").waitFor();
  await shot(phone, "phone-not-read");
  await phone.getByRole("button", { name: "أعد المحاولة" }).last().click();
  await phone.getByTestId("message-error").waitFor();
  await phone.unroute(thread, cut);
  await comeBack(phone);
  await phone.getByTestId("message-thread").waitFor();
  assert.equal(await phone.getByTestId("message-error").count(), 0);
  summary.loadsLater = true;

  // ── the team's room comes by itself too ────────────────────────────────────
  await desk.goto(`${base}/merchant/stores/${store.slug}/dashboard/orders/team`);
  await desk.getByTestId("team-thread-input").fill("صباح الخير.");
  await desk.getByTestId("team-thread-send").click();
  await desk.getByTestId("team-thread").getByText("صباح الخير.").waitFor();
  const room = await prisma.teamThread.findFirstOrThrow({ where: { storeId: store.id } });
  await prisma.teamMessage.create({
    data: {
      threadId: room.id,
      scope: "store",
      storeId: store.id,
      authorKind: "staff",
      authorId: randomUUID(),
      body: "صباح النور.",
    },
  });
  await comeBack(desk);
  await desk.getByTestId("team-thread").getByText("صباح النور.").waitFor();
  assert.equal(await desk.getByTestId("team-thread").locator("time").count(), 2);
  await shot(desk, "desk-team");
  summary.teamRoom = true;

  // ── a storefront customer: a visit begins nothing ──────────────────────────
  const visitor = await opened.phone("customer");
  const signUp = await visitor
    .context()
    .request.fetch(`${base}/api/store/${store.slug}/account/register`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      data: {
        phone: `+9647${String(Date.now()).slice(-9)}`,
        email: `${runId}.c@codiq.test`,
        password: PASSWORD,
        fullName: "زبون الواجهة",
      },
    });
  assert.equal(signUp.status(), 201, await signUp.text());
  await visitor.goto(`${base}/store/${store.slug}/account/messages`);
  const begin = visitor.getByRole("button", { name: "ابدأ المحادثة" });
  await begin.waitFor();
  await shot(visitor, "customer-start");
  const his = { storeId: store.id, customerId: { not: null } };
  assert.equal(await prisma.conversation.count({ where: his }), 0);
  await begin.click();
  await visitor.getByTestId("message-action-human").waitFor();
  await visitor.reload();
  await visitor.getByTestId("message-action-human").waitFor();
  await shot(visitor, "customer-thread");
  assert.equal(await prisma.conversation.count({ where: his }), 1);
  summary.visitBeginsNothing = true;

  assert.deepEqual(opened.errors, [], "no script errors on any side");
  console.log(JSON.stringify({ suite: "conversation-browser", ok: true, summary }, null, 2));
} finally {
  await browser?.close();
  if (store)
    await prisma.store
      .update({ where: { id: store.id }, data: { marketStatus: "unlisted" } })
      .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
