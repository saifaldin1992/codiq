/**
 * ق-188 — the platform wakes its owner when something is silently broken.
 *
 * ============================================================================
 * WHAT WAS ACTUALLY MISSING
 * ============================================================================
 *
 * Phase 24-أ shipped real observability: structured JSON logs, a correlation id
 * on every request and every job pass, actor and store stamped into the context,
 * one `request.failed` line per unmapped 5xx, and a `/ready` that checks the
 * database, the search engine, the mail provider and six config groups.
 *
 * Every one of those is READ BY A HUMAN WHO ALREADY SUSPECTS A PROBLEM. Nothing
 * in the platform ever reached out. A message that dead-lettered — a password
 * reset, an order confirmation, a trial-ending notice — was abandoned in a table
 * nobody opens, and the first news of it was a merchant asking why his shopper
 * never heard from him. `docs/DISASTER_RECOVERY.md` says this in as many words:
 * nothing alerts on a backup that stops running.
 *
 * ============================================================================
 * WHAT THIS CAN AND CANNOT SEE — STATED, NOT IMPLIED
 * ============================================================================
 *
 * It runs in the worker process with the other jobs, so it cannot see that process being dead:
 * the watch outside the server does (ق-527), and the owner's light turns yellow when the jobs go
 * quiet (platform-heartbeat.ts). What this DOES close is the larger everyday gap: the queue that
 * quietly stops draining, and the messages that quietly give up.
 *
 * The alert channel is email, and email is part of what can fail. An alert that no
 * mail could carry goes to Sentry instead, which has a mail of its own (ق-577); and
 * every alert is on the owner's light and in «الحالة والأعطال» (ق-529), mailed or not.
 *
 * ============================================================================
 * WHY THE ROW IS THE STATE
 * ============================================================================
 *
 * One row per open alert, and its EXISTENCE is the condition being live. That
 * makes repetition impossible by construction: a condition that persists for a
 * week is one email, because the second pass finds the row already there and
 * says nothing. The fastest way to make an alert channel worthless is to let it
 * repeat until the reader filters it away.
 *
 * The recovery notice matters as much as the alert. An owner told that his
 * queue stalled and never told it recovered will either assume the worst or
 * learn to ignore the channel; both end with him not reading it.
 *
 * Delivery goes DIRECTLY through the provider, never through the outbox. That
 * is not an optimisation — the outbox is one of the things being watched, and
 * an alert about a stalled queue that is itself enqueued in that queue would be
 * delivered exactly when it is no longer needed.
 */
import { prisma } from "../db/prisma.js";
import { dbForPlatformDesk } from "../db/tenant-router.js";
import { logger } from "../logging/logger.js";
import { reportBackgroundFault } from "../observability/sentry.js";
import { RETURNED_BY_ADDRESS } from "../notifications/mail-returned.js";
import type { NotificationProvider } from "../notifications/notification-provider.js";
import { supportReplyTo } from "../notifications/notification-provider.js";
import { noBackupSince } from "../backup/backup-record.js";
import {
  alertRecipients,
  closeAlert,
  keepAlert,
  SWITCH_OF,
  type AlertSwitch,
  type HealthAlertKind,
} from "./platform-alert-log.js";
import { faultsSince } from "./platform-faults.js";
import { beat } from "./platform-heartbeat.js";
import { manyTries } from "./sign-in-tries.js";
import { baghdadDay } from "./store-traffic.service.js";

/** Shorter than any clock calls: it runs at every call (jobs/scheduler.ts). */
export const HEALTH_WATCH_INTERVAL_MS = 5 * 60 * 1000;

/**
 * How far past its due time a row must sit before the queue counts as stalled.
 * The outbox loop is told of every message and wakes for every retry, so fifteen minutes is not a
 * tight deadline being missed — it is a loop that has stopped or is failing every pass.
 *
 * ق-574: a server that slept owes nothing for those hours. The queue counts as stalled once this
 * process has been up as long and has still not drained it.
 */
const STALLED_AFTER_MS = 15 * 60 * 1000;
const upSince = () => new Date(Date.now() - process.uptime() * 1000);

/** Dead letters are counted over a day, so one bad hour does not alert forever. */
const DEAD_LETTER_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * ق-427: a message is tried for a day, so waiting for one to give up is hearing of an outage a day
 * late. Five refusals in a row take about eight minutes.
 */
const FAILING_AFTER_ATTEMPTS = 5;

/** ق-549: the second sender hides an outage of the first one, so the owner is told of it. */
const SECOND_SENDER_WINDOW_MS = 60 * 60 * 1000;

/** ق-527: so long without a new fault, and the alert is over. */
const FAULT_WINDOW_MS = 6 * 60 * 60 * 1000;

interface HealthCheck {
  kind: HealthAlertKind;
  failing: boolean;
  /** Arabic, and written for the person woken by it: what, how much, what next. */
  detail: string;
}

export async function evaluateHealth(
  now = new Date(),
  awakeSince = upSince()
): Promise<HealthCheck[]> {
  const longEnough = now.valueOf() - awakeSince.valueOf() >= STALLED_AFTER_MS;
  const [deadLetters, stalled, failing, bySecond] = await Promise.all([
    dbForPlatformDesk().notificationOutbox.count({
      where: {
        status: "dead_letter",
        // ق-576: an address its owner wrote wrong is not the platform's fault to be woken by.
        lastOutcome: { notIn: RETURNED_BY_ADDRESS },
        updatedAt: { gte: new Date(now.valueOf() - DEAD_LETTER_WINDOW_MS) },
      },
    }),
    dbForPlatformDesk().notificationOutbox.count({
      where: {
        status: { in: ["pending", "retry_scheduled"] },
        nextAttemptAt: { lt: new Date(now.valueOf() - STALLED_AFTER_MS) },
      },
    }),
    dbForPlatformDesk().notificationOutbox.count({
      where: { status: "retry_scheduled", attemptCount: { gte: FAILING_AFTER_ATTEMPTS } },
    }),
    sentBySecond(now),
  ]);

  return [
    ...(await platformChecks(now)),
    {
      kind: "outbox_dead_letters",
      failing: deadLetters > 0,
      detail: `${deadLetters} رسالة استسلمت نهائياً خلال آخر 24 ساعة. كلّ واحدة منها شخصٌ لم تصله رسالته — تأكيد طلب، أو رابط استعادة كلمة مرور. سببها وزرّ «أعد الإرسال» في إعدادات المنصّة ← «رسائل لم تصل».`,
    },
    {
      kind: "outbox_stalled",
      failing: stalled > 0 && (longEnough || (await isOpen("outbox_stalled"))),
      detail: `${stalled} رسالة تجاوز موعد إرسالها بأكثر من 15 دقيقة. الإرسال يعمل فور كتابة الرسالة، فتأخّرٌ بهذا الحجم يعني أنّه متوقّف. اطلب من مبرمج المنصّة أن يفحصه الآن.`,
    },
    {
      kind: "outbox_failing",
      failing: failing + bySecond > 0,
      detail: !failing
        ? secondSends(bySecond)
        : `${failing} رسالة يرفضها مزوّد البريد منذ دقائق، وتُعاد محاولتها يوماً كاملاً ولا تضيع. السبب عند المزوّد غالباً (مفتاح، دومين، حصّة، أو توقّف): افتح لوحته. وحين يعود تُرسل وحدها خلال ربع ساعة تقريباً.`,
    },
  ];
}

const isOpen = async (kind: HealthAlertKind) =>
  (await prisma.platformHealthAlert.count({ where: { kind } })) > 0;

/** A sent row keeps the time it was due, and that is what the queue's index is ordered by. */
const sentBySecond = (now: Date) =>
  dbForPlatformDesk().notificationOutbox.count({
    where: {
      status: "sent",
      nextAttemptAt: { gte: new Date(now.valueOf() - SECOND_SENDER_WINDOW_MS) },
      lastOutcome: "cloudflare_accepted",
    },
  });

const secondSends = (count: number) =>
  `${count} رسالة خرجت خلال الساعة الأخيرة من المرسل الاحتياطي، لأنّ المزوّد الأوّل رفضها أو لم يُجب. الرسائل تصل، لكنّ الاحتياطي له حدّ يوميّ. السبب عند المزوّد الأوّل غالباً (مفتاح، دومين، حصّة، أو توقّف): افتح لوحته.`;

/** ق-527: the server's own faults, and the last copy of the database. */
async function platformChecks(now: Date): Promise<HealthCheck[]> {
  const [faults, noCopySince, tries] = await Promise.all([
    faultsSince(new Date(now.valueOf() - FAULT_WINDOW_MS)),
    noBackupSince(prisma, now),
    manyTries(now),
  ]);
  const last = faults.last;
  const where = last
    ? `\n\nللمبرمج — آخر موضع: ${last.lastPlace}` +
      (last.lastRequestId ? `، ورقم الطلب في السجلّ: ${last.lastRequestId}` : "")
    : "";
  return [
    {
      kind: "server_faults",
      failing: faults.count > 0,
      detail: `حدث خلل في المنصّة ${faults.count} مرّة خلال آخر ستّ ساعات. من صادفه رأى «حدث خطأ غير متوقع»، أو تعطّل عملٌ يجري في الخلفيّة. أرسل هذه الرسالة إلى مبرمج المنصّة.${where}`,
    },
    {
      kind: "backup_late",
      failing: noCopySince !== null,
      detail: `النسخة الاحتياطيّة لبيانات المنصّة تُؤخذ كلّ ستّ ساعات، ولم تصل واحدة منذ ${noCopySince ? baghdadDay(noCopySince) : ""}. المنصّة تعمل، لكنّ ما استجدّ بعدها لا نسخة له. اطلب من مبرمج المنصّة أن يفتح «backup» في GitHub Actions ويرى سبب توقّفها.`,
    },
    {
      kind: "sign_in_tries",
      failing: tries !== null,
      detail: `أحدٌ يجرّب كلمات مرور على حسابك أو حساب من فريقك: ${tries ?? 0} محاولة خطأ خلال ساعة، ولم يدخل بها. إن لم تكن أنت، فغيّر كلمة المرور. أيّ حساب، ومن أيّ جهاز، في لوحتك ← «المراقبة» ← «الدخول والمحاولات».`,
    },
  ];
}

/**
 * NOT named `send`. `tests/list-envelope.guard.mjs` indexes every function in
 * `services/` BY NAME and concatenates same-named bodies, so a private helper
 * called `send` here merged into the guard's view of `response.send(...)` in the
 * prescription routes and made two of them look like unpaginated collections.
 * The guard was right to be naive and this name was wrong to be generic.
 */
const NO_MAIL = { ok: false, outcome: "no_provider_configured" };

async function mailOwners(
  provider: NotificationProvider | null,
  mails: AlertSwitch[],
  subject: string,
  body: string
): Promise<number> {
  const recipients = await alertRecipients(...mails);
  if (!recipients.length) {
    // Not an error: a platform with no active owner has nobody to wake, or he turned this mail
    // off (ق-529). Said out loud so a silent channel is never mistaken for a healthy one.
    logger.warn("health.no_recipients", { job: "health-watch" });
    return 0;
  }
  let delivered = 0;
  for (const to of recipients) {
    const mail = { to, subject, body, replyTo: supportReplyTo("account") };
    const outcome = (await provider?.sendEmail(mail)) ?? NO_MAIL;
    if (outcome.ok) delivered += 1;
    else {
      // ق-577: told outside, by a road that is not this mail.
      reportBackgroundFault(new Error(`لم يصل بالبريد: ${subject}`), `alert:${mails[0]}`);
      logger.error("health.alert_undelivered", { job: "health-watch", outcome: outcome.outcome });
    }
  }
  return delivered;
}

interface HealthWatchResult {
  opened: HealthAlertKind[];
  resolved: HealthAlertKind[];
  stillOpen: HealthAlertKind[];
  notified: number;
}

/**
 * One pass: evaluate, then reconcile the alert table against reality. Opening
 * and resolving both notify; an unchanged condition says nothing at all.
 */
export async function runHealthWatch(
  provider: NotificationProvider | null,
  now = new Date(),
  awakeSince = upSince()
): Promise<HealthWatchResult> {
  const result: HealthWatchResult = { opened: [], resolved: [], stillOpen: [], notified: 0 };
  await beat("jobs", now);
  const checks = await evaluateHealth(now, awakeSince);
  const open = new Set(
    (await prisma.platformHealthAlert.findMany({ select: { kind: true } })).map((row) => row.kind)
  );

  for (const check of checks) {
    if (check.failing && !open.has(check.kind)) {
      // The row is written FIRST. If the mail then fails, the alert is still
      // recorded and will not re-fire every five minutes against a provider
      // that is refusing — the undelivered line in the log is the trail.
      await prisma.platformHealthAlert.create({
        data: { kind: check.kind, openedAt: now, lastNotifiedAt: now, detail: check.detail },
      });
      await keepAlert(check.kind, check.detail, now);
      result.opened.push(check.kind);
      logger.error("health.alert_opened", {
        job: "health-watch",
        kind: check.kind,
        detail: check.detail,
      });
      result.notified += await mailOwners(
        provider,
        [SWITCH_OF[check.kind]],
        `تنبيه من كودك: ${ALERT_TITLES[check.kind]}`,
        `${check.detail}\n\nهذه رسالة آليّة من مراقب صحّة المنصّة. سيصلك إشعارٌ آخر حين تنتهي الحالة.`
      );
    } else if (check.failing) {
      result.stillOpen.push(check.kind);
    } else if (open.has(check.kind)) {
      await prisma.platformHealthAlert.delete({ where: { kind: check.kind } });
      await closeAlert(check.kind, now);
      result.resolved.push(check.kind);
      logger.info("health.alert_resolved", { job: "health-watch", kind: check.kind });
      result.notified += await mailOwners(
        provider,
        [SWITCH_OF[check.kind], "back"],
        `انتهت: ${ALERT_TITLES[check.kind]}`,
        `الحالة التي نبّهناك إليها لم تعد قائمة. لا إجراء مطلوب.`
      );
    }
  }

  return result;
}

const ALERT_TITLES: Record<HealthAlertKind, string> = {
  outbox_dead_letters: "رسائل استسلمت نهائياً",
  outbox_stalled: "إرسال الرسائل متوقّف",
  outbox_failing: "مزوّد البريد يرفض الرسائل",
  server_faults: "حدث خلل في المنصّة",
  backup_late: "النسخة الاحتياطية متأخرة",
  sign_in_tries: "محاولات دخول كثيرة",
};
