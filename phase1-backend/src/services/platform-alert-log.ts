/**
 * ق-529 — what the platform's owner was told of, kept whether or not it was mailed, and which of
 * the mails he turned off. The platform being down and a sign-in from a new device cannot be
 * turned off: the first is sent from outside, and the second is how he hears of an intruder.
 */
import { prisma } from "../db/prisma.js";

/** Mirrored by the CHECK constraint on `platform_health_alerts.kind`. */
export type HealthAlertKind =
  | "outbox_dead_letters"
  | "outbox_stalled"
  | "outbox_failing"
  | "server_faults"
  | "backup_late"
  | "sign_in_tries";

/** What may be turned off. Mirrored by the CHECK on `platform_alerts_off.kind`. */
export const ALERT_SWITCHES = ["faults", "copy", "mail", "tries", "back"] as const;
export type AlertSwitch = (typeof ALERT_SWITCHES)[number];

export const SWITCH_OF: Record<HealthAlertKind, AlertSwitch> = {
  outbox_dead_letters: "mail",
  outbox_stalled: "mail",
  outbox_failing: "mail",
  server_faults: "faults",
  backup_late: "copy",
  sign_in_tries: "tries",
};

export const keepAlert = (
  kind: HealthAlertKind | "new_device",
  detail: string,
  openedAt = new Date()
) => prisma.platformAlertLog.create({ data: { kind, detail, openedAt } });

export const closeAlert = (kind: HealthAlertKind, closedAt: Date) =>
  prisma.platformAlertLog.updateMany({ where: { kind, closedAt: null }, data: { closedAt } });

/** Every platform owner who can still sign in, less those who turned one of these mails off. */
export async function alertRecipients(...mails: AlertSwitch[]): Promise<string[]> {
  const owners = await prisma.platformOwner.findMany({
    where: { isActive: true, alertsOff: { none: { kind: { in: mails } } } },
    select: { email: true },
  });
  return owners.map((owner) => owner.email);
}
