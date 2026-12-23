/**
 * «لديك رسالة لم تُقرأ» (spec §٥) — a message left unread for half an hour is mailed, once.
 *
 * The assistant promises it on handing over («تصلك رسالة بالبريد حين يردّ»), so this keeps a word
 * the platform already gave. Each candidate is one participant of one conversation whose OTHER side
 * wrote more than thirty minutes ago, after the participant last read and after he was last
 * mailed. Mailing stamps `notified_at`, so the same message is never mailed twice; and a
 * participant is mailed at most once an hour per conversation, however many messages arrive.
 *
 * Who is not mailed: a muted participant, a blocked conversation, a store while its assistant is
 * still answering (nobody waits on the store then), a shopper whose address is not confirmed.
 * The scheduler's half-hour tick makes «half an hour» between thirty and sixty minutes.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { mailOwners } from "./owner-mail.js";

export const UNREAD_MAIL_INTERVAL_MS = 10 * 60 * 1000;
const PAGE = 200;

type Candidate = {
  conversation_id: string;
  store_id: string;
  store_slug: string;
  store_name: string;
  party_kind: "shopper" | "customer" | "store";
  party_id: string;
  waiting_since: Date;
  recipient: string | null;
  customer_name: string | null;
};

/**
 * Reads across every store — the scheduler's job, like the other scanners. It names no model, so
 * the tenant ratchet is not the question; the day a store lives in its own cell, this pass runs per
 * cell like the rest of the worker.
 */
async function candidates(after: string | null) {
  return prisma.$queryRaw<Candidate[]>`
    SELECT c.id AS conversation_id, c.store_id, s.slug AS store_slug, s.name AS store_name,
           p.party_kind, p.party_id,
           CASE WHEN p.party_kind = 'store' THEN c.shopper_last_at ELSE c.store_last_at END
             AS waiting_since,
           CASE p.party_kind
             WHEN 'shopper' THEN (SELECT sh.email FROM shoppers sh
                                  WHERE sh.id = p.party_id AND sh.email_verified_at IS NOT NULL)
             WHEN 'customer' THEN (SELECT cu.email FROM customers cu WHERE cu.id = p.party_id)
             ELSE (SELECT m.email FROM merchants m WHERE m.id = s.merchant_id)
           END AS recipient,
           COALESCE(
             (SELECT sh.full_name FROM shoppers sh WHERE sh.id = c.shopper_id),
             (SELECT cu.full_name FROM customers cu WHERE cu.id = c.customer_id)
           ) AS customer_name
    FROM conversation_participants p
    JOIN conversations c ON c.id = p.conversation_id
    JOIN stores s ON s.id = c.store_id
    WHERE p.left_at IS NULL
      AND (p.muted_until IS NULL OR p.muted_until < now())
      AND c.blocked_by IS NULL
      AND (p.notified_at IS NULL OR p.notified_at < now() - interval '1 hour')
      AND (
        (p.party_kind IN ('shopper', 'customer')
          AND c.store_last_at > p.last_read_at
          AND c.store_last_at < now() - interval '30 minutes'
          AND (p.notified_at IS NULL OR p.notified_at < c.store_last_at))
        OR
        (p.party_kind = 'store' AND NOT c.assistant_active
          AND c.shopper_last_at > p.last_read_at
          AND c.shopper_last_at < now() - interval '30 minutes'
          AND (p.notified_at IS NULL OR p.notified_at < c.shopper_last_at))
      )
      AND (${after}::text IS NULL OR (c.id::text || p.party_kind) > ${after}::text)
    ORDER BY c.id::text || p.party_kind
    LIMIT ${PAGE}`;
}

/** Where the link in the mail leads: the recipient's own screen for this conversation. */
function pathFor(row: Candidate) {
  if (row.party_kind === "shopper") return `/market/messages/${row.conversation_id}`;
  if (row.party_kind === "customer") return `/store/${row.store_slug}/account/messages`;
  return `/merchant/dashboard/orders/messages?c=${row.conversation_id}`;
}

async function mail(row: Candidate) {
  const stamp = row.waiting_since.getTime();
  await prisma.$transaction(async (tx) => {
    // Stamped whether or not there is an address: otherwise a buyer with none is re-read forever.
    await tx.conversationParticipant.updateMany({
      where: {
        conversationId: row.conversation_id,
        partyKind: row.party_kind,
        partyId: row.party_id,
      },
      data: { notifiedAt: new Date() },
    });
    if (!row.recipient) return;
    await tx.notificationOutbox.create({
      data: {
        storeId: row.store_id,
        eventType: "message.unread",
        recipientKind: row.party_kind === "store" ? "merchant" : "customer",
        channel: "email",
        recipient: row.recipient,
        dedupeKey: `message_unread:${row.conversation_id}:${row.party_kind}:${stamp}`,
        payload: {
          storeName: row.store_name,
          storeSlug: row.store_slug,
          customerName: row.customer_name ?? "زبون",
          path: pathFor(row),
        },
      },
    });
  });
}

/**
 * ر-ب: the platform's word to a store, unread by its owner for half an hour — mailed once per
 * message, at most once an hour, to the owner's address.
 */
async function mailPlatformThreads() {
  const rows = await prisma.$queryRaw<
    { id: string; store_id: string; store_name: string; email: string; platform_last_at: Date }[]
  >`
    SELECT t.id, t.store_id, s.name AS store_name, m.email, t.platform_last_at
    FROM platform_threads t
    JOIN stores s ON s.id = t.store_id
    JOIN merchants m ON m.id = s.merchant_id
    WHERE t.platform_last_at > t.store_read_at
      AND t.platform_last_at < now() - interval '30 minutes'
      AND (t.store_notified_at IS NULL OR
           (t.store_notified_at < t.platform_last_at
            AND t.store_notified_at < now() - interval '1 hour'))
    ORDER BY t.platform_last_at
    LIMIT ${PAGE}`;
  let mailed = 0;
  for (const row of rows) {
    const stamp = row.platform_last_at.getTime();
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        UPDATE platform_threads SET store_notified_at = now() WHERE id = ${row.id}::uuid`;
      await tx.notificationOutbox.create({
        data: {
          storeId: row.store_id,
          eventType: "platform_message.unread",
          recipientKind: "merchant",
          channel: "email",
          recipient: row.email,
          dedupeKey: `platform_message_unread:${row.id}:${stamp}`,
          payload: { storeName: row.store_name, path: "/merchant/dashboard/orders/codiq" },
        },
      });
    });
    mailed += 1;
  }
  return mailed;
}

/** ق-477: and a store's word that came inside the owner's quiet hour, still unread after it. */
async function mailOwnersOfUnread() {
  const rows = await prisma.$queryRaw<{ store_id: string }[]>`
    SELECT store_id FROM platform_threads
    WHERE store_last_at > platform_read_at
      AND store_last_at < now() - interval '30 minutes'
      AND platform_notified_at < store_last_at
      AND platform_notified_at < now() - interval '1 hour'
    ORDER BY store_last_at
    LIMIT ${PAGE}`;
  let mailed = 0;
  for (const row of rows) {
    const now = new Date();
    if (await prisma.$transaction((tx) => mailOwners(tx, row.store_id, now))) mailed += 1;
  }
  return mailed;
}

export async function scanUnreadMessages() {
  const result = { candidates: 0, mailed: 0, noAddress: 0, duplicates: 0, platform: 0, owners: 0 };
  result.platform = await mailPlatformThreads();
  result.owners = await mailOwnersOfUnread();
  let after: string | null = null;
  for (;;) {
    const rows = await candidates(after);
    if (!rows.length) break;
    const last = rows.at(-1)!;
    after = `${last.conversation_id}${last.party_kind}`;
    result.candidates += rows.length;
    for (const row of rows) {
      try {
        await mail(row);
        if (row.recipient) result.mailed += 1;
        else result.noAddress += 1;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
          result.duplicates += 1;
        else throw error;
      }
    }
  }
  return result;
}
