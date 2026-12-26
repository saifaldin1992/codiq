/**
 * ق-417 — news about an account's own protection, mailed to the account's own address. Storeless,
 * like the reset mail: no store's daily cap holds it back.
 */
import { prisma } from "../db/prisma.js";
import type { Prisma } from "@prisma/client";
import { signalOutboxWork } from "../jobs/outbox-signal.js";

export const ACCOUNT_NOTICE_EVENT = "account.security_notice";
export type SecondFactorNotice = "second_factor_stopped" | "second_factor_on" | "second_factor_off";
/** ق-527: his own account, and a member of his team. */
type DeviceNotice = "new_device" | "team_new_device";

export async function mailAccountNotice(
  email: string,
  notice: SecondFactorNotice | DeviceNotice,
  db: Prisma.TransactionClient = prisma,
  facts: Record<string, string> = {}
) {
  await db.notificationOutbox.create({
    data: {
      storeId: null,
      eventType: ACCOUNT_NOTICE_EVENT,
      recipientKind: "account",
      channel: "email",
      recipient: email,
      payload: { ...facts, notice, at: new Date().toISOString() },
    },
  });
  signalOutboxWork();
}
