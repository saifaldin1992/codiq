/** ق-529 — «تنبيهاتي»: which mails the owner wants, where they go, and what he was told. */
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import {
  resolveNotificationProvider,
  supportReplyTo,
} from "../../notifications/notification-provider.js";
import { ALERT_SWITCHES, type AlertSwitch } from "../../services/platform-alert-log.js";

const LOG_SHOWN = 20;

export async function alertsView(platformOwnerId: string) {
  const [owner, off, log] = await Promise.all([
    prisma.platformOwner.findUniqueOrThrow({
      where: { id: platformOwnerId },
      select: { email: true },
    }),
    prisma.platformAlertOff.findMany({ where: { platformOwnerId }, select: { kind: true } }),
    prisma.platformAlertLog.findMany({
      orderBy: [{ openedAt: "desc" }, { id: "desc" }],
      take: LOG_SHOWN,
      select: { id: true, kind: true, detail: true, openedAt: true, closedAt: true },
    }),
  ]);
  const isOn = (kind: AlertSwitch) => !off.some((row) => row.kind === kind);
  return {
    email: owner.email,
    on: Object.fromEntries(ALERT_SWITCHES.map((kind) => [kind, isOn(kind)])),
    log,
  };
}

export async function setAlert(platformOwnerId: string, kind: AlertSwitch, on: boolean) {
  const row = { platformOwnerId, kind };
  if (on) await prisma.platformAlertOff.deleteMany({ where: row });
  else await prisma.platformAlertOff.createMany({ data: [row], skipDuplicates: true });
}

/** Sent as the alerts are: past the queue, straight to the mail company. */
export async function sendTestAlert(platformOwnerId: string) {
  const { email: to } = await prisma.platformOwner.findUniqueOrThrow({
    where: { id: platformOwnerId },
    select: { email: true },
  });
  const provider = resolveNotificationProvider();
  if (!provider)
    throw new HttpError(409, "MAIL_NOT_SET", "بريد المنصة غير مضبوط بعد، فلن يصلك أي تنبيه.");
  const sent = await provider.sendEmail({
    to,
    subject: "تجربة تنبيهات كودك",
    body: "وصلت هذه الرسالة، فتنبيهات المنصة تصل إلى هذا البريد. لا إجراء مطلوب.",
    replyTo: supportReplyTo("account"),
  });
  if (!sent.ok)
    throw new HttpError(
      502,
      "MAIL_REFUSED",
      "رفضت شركة البريد الرسالة. اطلب من مبرمج المنصة فحصها."
    );
}
