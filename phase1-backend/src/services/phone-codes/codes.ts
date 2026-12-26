/**
 * ق-515 — a six-digit code sent to a phone or an email, and its reading back. A code lives ten
 * minutes, is read once and takes five wrong tries; the table keeps only its keyed hash. A number
 * is sent five an hour in one place and fifteen a day over all of them, so nobody's phone is
 * flooded.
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
import { mailCode } from "./mail.js";
import { codeSender, type PhoneChannel } from "./provider.js";

export const CODE_MINUTES = 10;
export const RESEND_SECONDS = 45;
const MAX_ATTEMPTS = 5;
const HOUR_MS = 60 * 60 * 1000;
const PER_HOUR = 5;
const PER_DAY = 15;

/**
 * `recover` (ق-518): a new password for the market account of this number. `sign_in` (ق-519): a
 * store's customer enters; `confirm_email`: he is in, and his address is confirmed.
 */
type CodePurpose = "order" | "recover" | "sign_in" | "confirm_email";
export type CodeChannel = PhoneChannel | "email";
/** Where the number is confirmed: a store, or the market (`storeId: null`). */
type CodePlace = { storeId: string | null };
/** `to`: the number, or the address when the channel is an email. */
type Asked = { place: CodePlace; purpose: CodePurpose; to: string };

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
const inTurn = (tx: Prisma.TransactionClient, { place, to }: Asked) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(
    hashtext(${`phone-code:${place.storeId ?? "market"}:${to}`}))`;

function tooSoon(createdAt: Date, now: Date) {
  const seconds = RESEND_SECONDS - Math.floor((now.valueOf() - createdAt.valueOf()) / 1000);
  return new HttpError(
    429,
    "CODE_TOO_SOON",
    "أرسلنا رمزاً قبل قليل. انتظر لحظات ثم اطلب رمزاً جديداً.",
    { retryAfterSeconds: Math.max(1, seconds) }
  );
}

async function withinBudgets({ place, to }: Asked) {
  const limits = [
    { scope: "phone_code", rawKey: `${place.storeId ?? "market"}:${to}`, limit: PER_HOUR },
    { scope: "phone_code_day", rawKey: to, limit: PER_DAY, windowMs: 24 * HOUR_MS },
  ];
  for (const limit of limits) await consumeStorefrontRateLimit({ windowMs: HOUR_MS, ...limit });
}

/**
 * ق-516: a store's code is on the merchant's credit, and the market's on Codiq. Without credit
 * enough it is not sent, which ends as any number no message reaches; a message that was not
 * handed over takes nothing.
 */
async function paidFor(
  { place: { storeId }, purpose }: Asked,
  message: { channel: PhoneChannel; codeId: string },
  send: () => Promise<boolean>
) {
  if (!storeId) return send();
  const taken = await takeCredit({ storeId, purpose, ...message });
  if (!taken) return false;
  const sent = await send();
  if (!sent) await giveBack(taken);
  return sent;
}

type Signed = Asked & { signedBy: string };

/** Writes a new code and answers it, or refuses: too soon after the last, or over his budget. */
async function newCode(asked: Asked, channel: CodeChannel) {
  const { place, purpose, to } = asked;
  const now = new Date();
  const id = crypto.randomUUID();
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const his = { storeId: place.storeId, destination: to, purpose };
  const db = await codesOf(place);
  const last = {
    where: { ...his, channel, failedAt: null },
    orderBy: { createdAt: "desc" },
  } as const;
  const waits = (row: { createdAt: Date } | null) =>
    row !== null && now.valueOf() - row.createdAt.valueOf() < RESEND_SECONDS * 1000;
  const recent = await db.phoneCode.findFirst(last);
  if (recent && waits(recent)) throw tooSoon(recent.createdAt, now);
  await withinBudgets(asked);
  await db.$transaction(async (tx) => {
    await inTurn(tx, asked);
    // Two presses at once: the second meets the first's code and waits like anyone.
    const meanwhile = await tx.phoneCode.findFirst(last);
    if (meanwhile && waits(meanwhile)) throw tooSoon(meanwhile.createdAt, now);
    await tx.phoneCode.create({
      data: {
        ...{ id, ...his, channel, createdAt: now },
        codeHash: hashed(id, code, keys.signing),
        expiresAt: new Date(now.valueOf() + CODE_MINUTES * 60_000),
      },
    });
  });
  return { id, code };
}

/** Hands the message over; false when it could not be. An email costs the merchant nothing. */
async function handOver(
  asked: Signed,
  channel: CodeChannel,
  { id, code }: { id: string; code: string }
) {
  const { place, to, signedBy } = asked;
  if (channel === "email") return mailCode({ storeId: place.storeId, to, code });
  const sender = codeSender();
  if (!sender) return false;
  const message = { to, channel, code, body: words(signedBy, code) };
  return paidFor(asked, { channel, codeId: id }, () =>
    sender.send(message).catch((error: unknown) => {
      logger.error("phone_code.send_failed", { channel, err: error });
      return false;
    })
  );
}

/**
 * Sends a new code, in the store's or the market's name. Answers false when the message could not
 * be handed over on this channel.
 */
export async function sendCode(asked: Signed, channel: CodeChannel): Promise<boolean> {
  if (channel !== "email" && !codeSender()) return false;
  const made = await newCode(asked, channel);
  const sent = await handOver(asked, channel, made);
  if (!sent) {
    const db = await codesOf(asked.place);
    await db.phoneCode.update({ where: { id: made.id }, data: { failedAt: new Date() } });
  }
  return sent;
}

/**
 * ق-518: a code asked for before anyone is signed in. The page is told the same thing, as fast,
 * whether the number or the address is somebody's or nobody's; only somebody's is written to.
 */
export async function sendCodeQuietly(asked: Signed, channel: CodeChannel, somebodys: boolean) {
  const made = await newCode(asked, channel);
  if (somebodys)
    void handOver(asked, channel, made).catch((error: unknown) =>
      logger.error("phone_code.send_failed", { channel, err: error })
    );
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
  const { place, purpose, to } = asked;
  const db = await codesOf(place);
  const refusal = await db.$transaction(async (tx) => {
    await inTurn(tx, asked);
    const alive = await tx.phoneCode.findMany({
      where: {
        ...{ storeId: place.storeId, destination: to, purpose },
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
export async function onItsWay({ place, purpose, to }: Asked) {
  const db = await codesOf(place);
  const alive = await db.phoneCode.findFirst({
    where: {
      ...{ storeId: place.storeId, destination: to, purpose },
      ...{ failedAt: null, consumedAt: null, expiresAt: { gt: new Date() } },
    },
    select: { id: true },
  });
  return alive !== null;
}

/** Did a message by SMS — the last way to reach a number — fail for it a moment ago? */
export async function couldNotReach({ place, purpose, to }: Asked) {
  const db = await codesOf(place);
  const failed = await db.phoneCode.findFirst({
    where: {
      ...{ storeId: place.storeId, destination: to, purpose, channel: "sms" },
      ...{ failedAt: { not: null }, createdAt: { gt: new Date(Date.now() - HOUR_MS / 2) } },
    },
    select: { id: true },
  });
  return failed !== null;
}
