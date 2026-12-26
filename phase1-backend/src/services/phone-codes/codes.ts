/**
 * ق-515 — a six-digit code sent to a phone, and its reading back. A code lives ten minutes, is
 * read once and takes five wrong tries; the table keeps only its keyed hash. A number is sent five
 * an hour in one place and fifteen a day over all of them, so nobody's phone is flooded.
 */
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { buildKeys } from "../../auth/keys.js";
import { config } from "../../config.js";
import { prisma } from "../../db/prisma.js";
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { logger } from "../../logging/logger.js";
import { giveBack, takeCredit } from "../message-credit/balance.js";
import { consumeStorefrontRateLimit } from "../storefront/rate-limit.js";
import { codeSender, type PhoneChannel } from "./provider.js";

export const CODE_MINUTES = 10;
export const RESEND_SECONDS = 45;
const MAX_ATTEMPTS = 5;
const HOUR_MS = 60 * 60 * 1000;
const PER_HOUR = 5;
const PER_DAY = 15;

type CodePurpose = "order";
/** Where the number is confirmed: a store, or the market (`storeId: null`). */
type CodePlace = { storeId: string | null };
type Asked = { place: CodePlace; purpose: CodePurpose; phone: string };

/** A store's codes are the store's data; the market's are the platform's own. */
const codesOf = async ({ storeId }: CodePlace) => (storeId ? dbForStoreWrite(storeId) : prisma);

const keys = buildKeys(config.sessionJwtSecret, config.sessionJwtSecretPrevious).otp;
const hashed = (id: string, code: string, key: Buffer) =>
  crypto.createHmac("sha256", key).update(`${id}:${code}`).digest("hex");
const matches = (row: { id: string; codeHash: string }, code: string) =>
  keys.verifying.some((key) =>
    crypto.timingSafeEqual(Buffer.from(hashed(row.id, code, key)), Buffer.from(row.codeHash))
  );

const words = (name: string, code: string) =>
  `${name}: رمزك هو ${code}. صالح لمدة ١٠ دقائق. لا تعطه لأحد.`;

/** One number's codes in one place are made one after another. */
const inTurn = (tx: Prisma.TransactionClient, { place, phone }: Asked) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(
    hashtext(${`phone-code:${place.storeId ?? "market"}:${phone}`}))`;

function tooSoon(createdAt: Date, now: Date) {
  const seconds = RESEND_SECONDS - Math.floor((now.valueOf() - createdAt.valueOf()) / 1000);
  return new HttpError(
    429,
    "CODE_TOO_SOON",
    "أرسلنا رمزاً قبل قليل. انتظر لحظات ثم اطلب رمزاً جديداً.",
    { retryAfterSeconds: Math.max(1, seconds) }
  );
}

async function withinBudgets({ place, phone }: Asked) {
  const limits = [
    { scope: "phone_code", rawKey: `${place.storeId ?? "market"}:${phone}`, limit: PER_HOUR },
    { scope: "phone_code_day", rawKey: phone, limit: PER_DAY, windowMs: 24 * HOUR_MS },
  ];
  for (const limit of limits) await consumeStorefrontRateLimit({ windowMs: HOUR_MS, ...limit });
}

/**
 * ق-516: a store's code is on the merchant's credit, and the market's on Codiq. Without credit
 * enough it is not sent, which ends as any number no message reaches; a message that was not
 * handed over takes nothing.
 */
async function paidFor(
  { storeId }: CodePlace,
  message: { channel: PhoneChannel; codeId: string },
  send: () => Promise<boolean>
) {
  if (!storeId) return send();
  const taken = await takeCredit({ storeId, ...message });
  if (!taken) return false;
  const sent = await send();
  if (!sent) await giveBack(taken);
  return sent;
}

/**
 * Sends a new code, in the store's or the market's name. Answers false when the message could not
 * be handed over on this channel.
 */
export async function sendCode(
  asked: Asked & { signedBy: string },
  channel: PhoneChannel
): Promise<boolean> {
  const sender = codeSender();
  if (!sender) return false;
  const { place, purpose, phone } = asked;
  const now = new Date();
  const id = crypto.randomUUID();
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const his = { storeId: place.storeId, destination: phone, purpose };
  const db = await codesOf(place);
  const recent = await db.phoneCode.findFirst({
    where: { ...his, channel, failedAt: null },
    orderBy: { createdAt: "desc" },
  });
  const waits = (row: { createdAt: Date } | null) =>
    row !== null && now.valueOf() - row.createdAt.valueOf() < RESEND_SECONDS * 1000;
  if (recent && waits(recent)) throw tooSoon(recent.createdAt, now);
  await withinBudgets(asked);
  await db.$transaction(async (tx) => {
    await inTurn(tx, asked);
    // Two presses at once: the second meets the first's code and waits like anyone.
    const meanwhile = await tx.phoneCode.findFirst({
      where: { ...his, channel, failedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (meanwhile && waits(meanwhile)) throw tooSoon(meanwhile.createdAt, now);
    await tx.phoneCode.create({
      data: {
        ...{ id, ...his, channel, createdAt: now },
        codeHash: hashed(id, code, keys.signing),
        expiresAt: new Date(now.valueOf() + CODE_MINUTES * 60_000),
      },
    });
  });
  const message = { to: phone, channel, code, body: words(asked.signedBy, code) };
  const sent = await paidFor(place, { channel, codeId: id }, () =>
    sender.send(message).catch((error: unknown) => {
      logger.error("phone_code.send_failed", { channel, err: error });
      return false;
    })
  );
  if (!sent) await db.phoneCode.update({ where: { id }, data: { failedAt: new Date() } });
  return sent;
}

const TRIES_LEFT = [
  "",
  "بقيت لك محاولة واحدة.",
  "بقيت لك محاولتان.",
  "بقيت لك ٣ محاولات.",
  "بقيت لك ٤ محاولات.",
];
const expired = () => new HttpError(410, "CODE_EXPIRED", "انتهت صلاحية الرمز. اطلب رمزاً جديداً.");
const wrong = (left: number) =>
  left > 0
    ? new HttpError(422, "CODE_WRONG", `الرمز غير صحيح. ${TRIES_LEFT[left]}`, {
        attemptsLeft: left,
      })
    : new HttpError(422, "CODE_SPENT", "الرمز غير صحيح، وانتهت محاولاته. اطلب رمزاً جديداً.");

/**
 * Reads a code back. Any code still alive is taken: the one by WhatsApp may arrive after he asked
 * for another by message. A wrong try counts against the newest.
 */
export async function readCode(asked: Asked, code: string): Promise<void> {
  const { place, purpose, phone } = asked;
  const db = await codesOf(place);
  const refusal = await db.$transaction(async (tx) => {
    await inTurn(tx, asked);
    const alive = await tx.phoneCode.findMany({
      where: {
        ...{ storeId: place.storeId, destination: phone, purpose },
        ...{ failedAt: null, consumedAt: null, expiresAt: { gt: new Date() } },
      },
      orderBy: { createdAt: "desc" },
      take: PER_HOUR,
    });
    const [newest] = alive;
    if (!newest) return expired();
    if (newest.attempts >= MAX_ATTEMPTS) return wrong(0);
    if (!alive.some((row) => matches(row, code))) {
      await tx.phoneCode.update({
        where: { id: newest.id },
        data: { attempts: { increment: 1 } },
      });
      return wrong(MAX_ATTEMPTS - newest.attempts - 1);
    }
    await tx.phoneCode.updateMany({
      where: { id: { in: alive.map((row) => row.id) } },
      data: { consumedAt: new Date() },
    });
    return null;
  });
  if (refusal) throw refusal;
}

/** A code he may still type is on its way to him. */
export async function onItsWay({ place, purpose, phone }: Asked) {
  const db = await codesOf(place);
  const alive = await db.phoneCode.findFirst({
    where: {
      ...{ storeId: place.storeId, destination: phone, purpose },
      ...{ failedAt: null, consumedAt: null, expiresAt: { gt: new Date() } },
    },
    select: { id: true },
  });
  return alive !== null;
}

/** Did a message by SMS — the last way to reach a number — fail for it a moment ago? */
export async function couldNotReach({ place, purpose, phone }: Asked) {
  const db = await codesOf(place);
  const failed = await db.phoneCode.findFirst({
    where: {
      ...{ storeId: place.storeId, destination: phone, purpose, channel: "sms" },
      ...{ failedAt: { not: null }, createdAt: { gt: new Date(Date.now() - HOUR_MS / 2) } },
    },
    select: { id: true },
  });
  return failed !== null;
}
