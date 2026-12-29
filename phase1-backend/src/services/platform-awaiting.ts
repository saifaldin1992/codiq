/**
 * ق-498 — «ما ينتظر قرارك»: everything a merchant, a shopper or a store has put before the
 * platform and nobody has answered yet, each with how many and the page it is answered on. A new
 * queue of the platform's gets its line here.
 */
import { prisma } from "../db/prisma.js";
import { dbForPlatformDesk } from "../db/tenant-router.js";
import { marketDoor } from "./market-door.js";

const PAGE = "/platform/dashboard";

/** What waits among the messages; `modules/messaging/awaiting.ts` counts it. */
export interface MessagesAwaiting {
  threads: number;
  escalations: number;
  reports: number;
}

const PENDING = { where: { status: "pending" } };
const ESCALATED = {
  where: { escalatedAt: { not: null }, status: { in: ["open", "in_progress"] } },
};

/** What waits in the market. */
const marketQueues = (now: Date) => ({
  // ق-564: nine verified stores are in it, and only the owner opens it.
  market_ready: {
    page: "/market",
    count: async () => ((await marketDoor()).ready ? 1 : 0),
  },
  market_stores: {
    page: "/market",
    count: () => prisma.store.count({ where: { marketStatus: "pending" } }),
  },
  // A started hour is fixed: its offers are not decided any more.
  market_deals: {
    page: "/market-campaigns",
    count: () =>
      dbForPlatformDesk().marketDeal.count({
        where: { status: "pending", slot: { startsAt: { gt: now } } },
      }),
  },
  market_reels: {
    page: "/market-reels",
    count: () => dbForPlatformDesk().marketReel.count(PENDING),
  },
  // Claimed by the shopper with an address: the platform sends it.
  wheel_prizes: {
    page: "/market-wheel",
    count: () => prisma.wheelWin.count({ where: { status: "shipping" } }),
  },
});

/** One line per queue, in the order they are read: first who cannot work until an answer. */
const queues = (messages: MessagesAwaiting, now: Date) => ({
  registration_requests: {
    page: "/merchants/registration-requests",
    count: () => prisma.merchant.count({ where: { approvalStatus: "pending" } }),
  },
  upgrade_requests: {
    page: "/upgrade-requests",
    count: () => prisma.planUpgradeRequest.count(PENDING),
  },
  identity_requests: {
    page: "/identity",
    count: () => dbForPlatformDesk().storeIdentityRequest.count(PENDING),
  },
  brand_agencies: {
    page: "/brand-agencies",
    count: () => dbForPlatformDesk().brandAgency.count(PENDING),
  },
  merchant_messages: {
    page: "/messages",
    count: () => messages.threads,
  },
  escalated_conversations: {
    page: "/messages/escalations",
    count: () => messages.escalations,
  },
  message_reports: {
    page: "/messages/reports",
    count: () => messages.reports,
  },
  escalated_tickets: {
    page: "/market-support",
    count: () => dbForPlatformDesk().supportTicket.count(ESCALATED),
  },
  contact_messages: {
    page: "/market-support",
    count: () => prisma.marketContactMessage.count({ where: { status: "new" } }),
  },
  ...marketQueues(now),
});

export async function awaitingDecisions(messages: MessagesAwaiting, now = new Date()) {
  return Promise.all(
    Object.entries(queues(messages, now)).map(async ([key, { page, count }]) => ({
      key,
      count: await count(),
      href: PAGE + page,
    }))
  );
}
