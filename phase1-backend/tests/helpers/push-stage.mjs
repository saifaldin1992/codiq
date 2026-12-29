/**
 * The real app on a free port with a push service beside it, for the suites that read what a phone
 * was sent: `keysOn()` turns push on, `seenBy()` decrypts as the phone would. Call `close()` last.
 */
import { decryptPush, startFakePushService } from "./fake-push-service.mjs";

export async function pushStage() {
  process.env.CODIQ_ALLOW_OWNER_REGISTRATION ??= "true";
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // the fake push service's own certificate
  const { assertSafeTestDatabaseUrl } = await import("./test-database-guard.ts");
  assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
  const { prisma } = await import("../../src/db/prisma.ts");
  const { createApp } = await import("../../src/http/app.ts");
  const { domainEvents } = await import("../../src/events/domain-events.ts");
  const { generateVAPIDKeys } = await import("web-push");
  await prisma.storefrontRateLimit.deleteMany({});
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const push = await startFakePushService();
  process.env.CODIQ_PUSH_TEST_HOST = push.host;
  const vapid = generateVAPIDKeys();
  return {
    ...{ prisma, domainEvents, push, vapid, base: `http://127.0.0.1:${server.address().port}` },
    keysOn() {
      process.env.CODIQ_VAPID_PUBLIC_KEY = vapid.publicKey;
      process.env.CODIQ_VAPID_PRIVATE_KEY = vapid.privateKey;
      process.env.CODIQ_VAPID_SUBJECT = "mailto:push-test@codiq.test";
    },
    /** What a browser hands over when it says yes. */
    subscription: (name, keys, marketing = false) => ({
      endpoint: push.endpoint(name),
      keys: { p256dh: keys.p256dh, auth: keys.authKey },
      marketing,
    }),
    /** The pushes that reached one browser, decrypted as the phone would. */
    seenBy: (name, keys) =>
      push.received.filter((r) => r.path === `/push/${name}`).map((r) => decryptPush(r.body, keys)),
    async close(world) {
      await prisma.pushSubscription.deleteMany({
        where: { endpoint: { startsWith: `https://${push.host}/` } },
      });
      await world?.unlist();
      await push.close();
      server.close();
      await prisma.$disconnect();
    },
  };
}
