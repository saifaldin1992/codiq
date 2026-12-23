/**
 * Two people who used everything they could, for the erasure suites: a market shopper who bought
 * from store A, and a customer of store B who has the SAME phone. Every word either of them wrote,
 * and every word a merchant wrote about them, carries the person's own tag, so that `tracesOf` can
 * look for it. Built over HTTP the way it happens; what no screen writes is put in the table.
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { addHomeAddress, registerTestShopper, SHOPPER_TEST_PASSWORD } from "./market-shopper.mjs";
import { TINY_PNG } from "./moto-bucket.mjs";

/** A form with one small picture, under the name its route reads. */
export const picture = (field) => {
  const form = new FormData();
  form.append(field, new Blob([TINY_PNG], { type: "image/png" }), "p.png");
  return form;
};

/** Letters and digits no other row can hold. */
export const newTag = () => `z${randomBytes(5).toString("hex")}`;

/** The payload of a request that must succeed. */
export async function ok(answer, what) {
  const { status, payload } = await answer;
  assert.ok(status >= 200 && status < 300, `${what}: ${status} ${JSON.stringify(payload)}`);
  return payload;
}

/** One order moved along by its merchant, with a note about the buyer at every step. */
export async function deliver(prisma, merchant, orderId, tag) {
  const at = `/merchant/stores/${merchant.store.slug}/orders/${orderId}/status`;
  for (const toStatus of ["processing", "preparation", "out_for_delivery", "completed"]) {
    const { version } = await prisma.storeOrder.findUniqueOrThrow({ where: { id: orderId } });
    const body = { toStatus, expectedVersion: version, note: `اتصلت على ${tag}` };
    await ok(merchant.api.request(at, { method: "POST", body }), toStatus);
  }
}

/** What a merchant writes on somebody's order. */
async function merchantWritesOn(merchant, orderId, tag) {
  const at = `/merchant/stores/${merchant.store.slug}/orders/${orderId}`;
  const post = (path, body) => ok(merchant.api.request(at + path, { method: "POST", body }), path);
  await post("/notes", { body: `جارة ${tag} تستلم عنه` });
  await post("/whatsapp/sends", { templateKey: "orderCompleted" });
  await ok(merchant.api.request(`${at}/tags`, { method: "PUT", body: { tags: [tag] } }), "tags");
}

/** The market shopper: account, order, return, rating, ticket, chat, contact, feedback, links. */
export async function livedInShopper({ prisma, world, phone, tag, clearLimits }) {
  const { A, client } = world;
  const api = client();
  const send = async (path, method, body, extra = {}) => {
    await clearLimits();
    return ok(api.request(path, { method, body, ...extra }), `${method} ${path}`);
  };
  const email = `${tag}@codiq.test`;
  const signed = await registerTestShopper(api.request, prisma, phone, {
    fullName: `حسن ${tag}`,
    email,
  });
  const id = signed.shopper.id;
  const home = await addHomeAddress(api.request, prisma, phone);
  await prisma.shopperAddress.updateMany({
    where: { shopperId: id },
    data: {
      recipientName: `أمّ ${tag}`,
      addressLine: `زقاق ${tag}`,
      altPhoneNormalized: `${phone.slice(0, -1)}4`,
    },
  });
  await send("/market/me/avatar", "POST", undefined, { form: picture("image") });
  const buy = async (key) => {
    await send("/market/cart/items", "POST", { productId: A.product.id, quantity: 2 });
    const { order } = await send(
      `/market/checkout/${A.store.slug}`,
      "POST",
      { addressId: home.id, note: `الباب الأزرق ${tag}` },
      { headers: { "idempotency-key": `${tag}-${key}-idempotency` } }
    );
    return order;
  };
  const order = await buy("first");
  await merchantWritesOn(A, order.id, tag);
  await deliver(prisma, A, order.id, tag);
  await send(`/market/orders/${order.id}/rating`, "PUT", { storeStars: 5, note: `شكراً ${tag}` });
  await send(`/market/orders/${order.id}/return`, "POST", {
    reasonCode: "damaged",
    details: `كسرها ابن ${tag}`,
  });
  const { ticket } = await send("/market/tickets", "POST", {
    orderId: order.id,
    type: "damaged",
    subject: `شكوى ${tag}`,
    description: `أنا ${tag} ووصلني المنتج مكسوراً`,
  });
  await send(`/market/tickets/${ticket.id}/attachments`, "POST", undefined, {
    form: picture("image"),
  });
  const { conversation } = await send("/market/messages", "POST", { storeSlug: A.store.slug });
  await send(`/market/messages/${conversation.id}`, "POST", { action: "human" });
  await send(`/market/messages/${conversation.id}`, "POST", { body: `أنا ${tag}` });
  await send("/market/contact", "POST", {
    kind: "question",
    name: tag,
    phone,
    body: `اتصلوا على ${tag} من فضلكم`,
  });
  await send("/market/feedback", "POST", { stars: 4, note: `رأي ${tag}` });
  await send(`/market/favourites/products/${A.product.id}`, "PUT", {});
  await send(`/market/stores/${A.store.slug}/follow`, "PUT", {});
  await send("/auth/password/reset/request", "POST", { kind: "shopper", email });
  await send("/market/me", "PUT", {
    fullName: `حسن ${tag}`,
    email: `new-${email}`,
    gender: "male",
    interests: [],
  });
  await prisma.shopperPartnerLink.create({
    data: { shopperId: id, partner: "superqi", partnerAccountId: `acc-${tag}` },
  });
  await prisma.pushSubscription.create({
    data: { endpoint: `https://push.test/${tag}`, p256dh: "k", authKey: "a", shopperId: id },
  });
  return { id, api, send, buy, order, ticketId: ticket.id, password: SHOPPER_TEST_PASSWORD };
}

/** The customer of store B: account, prescription order, review with a photo, return, block. */
export async function livedInCustomer({ prisma, world, phone, tag, clearLimits }) {
  const { B, client } = world;
  const at = `/store/${B.store.slug}`;
  const desk = `/merchant/stores/${B.store.slug}`;
  const password = "StoreCustomer!2026";
  const email = `${tag}@codiq.test`;
  const api = client();
  let headers = {};
  const send = async (path, method, body, extra = {}) => {
    await clearLimits();
    const sent = { method, body, ...extra, headers: { ...headers, ...extra.headers } };
    return ok(api.request(at + path, sent), `${method} ${path}`);
  };
  const merchant = async (path, method, body) => {
    await clearLimits();
    return ok(B.api.request(desk + path, { method, body }), `${method} ${path}`);
  };
  const signIn = async () => {
    const { accessToken } = await send("/account/login", "POST", { phone, password });
    headers = { authorization: `Bearer ${accessToken}` };
  };
  const fullName = `زينب ${tag}`;
  const { account } = await send("/account/register", "POST", { phone, email, password, fullName });
  await signIn();
  const { address } = await send("/account/addresses", "POST", {
    recipientName: fullName,
    fullAddress: `محلة ${tag}`,
    landmark: `قرب جامع ${tag}`,
    city: "Baghdad",
    governorate: "Baghdad",
    phoneContact: phone,
    isDefault: true,
  });
  await send("/account/birthday", "PUT", { birthDate: "1990-05-05" });
  const product = { id: B.product.id };
  await prisma.product.update({ where: product, data: { requiresPrescription: true } });
  const variant = await prisma.productVariant.findFirstOrThrow({
    where: { productId: product.id },
  });
  const buy = async (key) => {
    await send("/cart/items", "POST", {
      productId: product.id,
      variantId: variant.id,
      quantity: 1,
    });
    const { cart } = await send("/cart", "GET");
    const body = {
      cartVersion: cart.version,
      addressId: address.id,
      paymentMethodCode: "cod",
      note: `رنّ على ${tag}`,
    };
    const extra = { headers: { "idempotency-key": `${tag}-${key}-idempotency` } };
    return (await send("/checkout", "POST", body, extra)).order;
  };
  const order = await buy("first");
  const prescription = `/account/orders/${order.id}/prescription`;
  await send(prescription, "POST", undefined, { form: picture("prescription") });
  await merchant(`/orders/${order.id}/prescription/review`, "POST", { decision: "approved" });
  await merchantWritesOn(B, order.id, tag);
  await deliver(prisma, B, order.id, tag);
  const mine = `/products/${product.id}/reviews/mine`;
  const { review } = await send(mine, "PUT", { rating: 5, body: `أنا ${tag} وأنصح به` });
  await send(`${mine}/photos`, "POST", undefined, { form: picture("image") });
  await merchant(`/reviews/${review.id}/hidden`, "PUT", { hidden: true, reason: `كتبه ${tag}` });
  const asked = await send(`/account/orders/${order.id}/returns`, "POST", {
    reason: `لم يناسب ${tag}`,
  });
  await merchant(`/returns/${asked.request.id}/decision`, "POST", {
    approve: false,
    note: `كلّمت ${tag}`,
  });
  await send("/account/wishlist", "POST", { variantId: variant.id, notifyOnRestock: true });
  const { conversation } = await send("/account/messages", "POST", {});
  await send(`/account/messages/${conversation.id}`, "POST", { action: "human" });
  await send(`/account/messages/${conversation.id}`, "POST", { body: `أنا ${tag}` });
  await send("/account/password/reset/request", "POST", { email });
  await merchant(`/customers/${account.id}`, "PATCH", { isActive: false, reason: `أزعجنا ${tag}` });
  await merchant(`/customers/${account.id}`, "PATCH", { isActive: true });
  await signIn();
  await send("/cart/items", "POST", { productId: product.id, variantId: variant.id, quantity: 1 });
  const his = { storeId: B.store.id, emailNormalized: email };
  await prisma.notificationUnsubscribe.create({ data: { ...his, source: "link" } });
  await prisma.notificationComplaint.create({ data: { ...his, note: `بلّغ ${tag}` } });
  const looked = { storeId: B.store.id, actorKind: "merchant", phoneNormalized: phone };
  await prisma.customerReliabilityLookup.create({ data: { ...looked, source: "lookup" } });
  return { id: account.id, api, send, buy, order, password, signIn };
}
