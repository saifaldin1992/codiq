/**
 * The words of the manual WhatsApp channel (WA-1): the three messages a merchant may word himself,
 * and the one the platform words for him — «ما جاوب على الهاتف» (ق-552).
 */
import { HttpError } from "../../auth/auth.errors.js";
import { publicUrl } from "../../notifications/messaging-compliance.service.js";
import { cashToCollectIqd } from "../delivery/fields.js";
import { orderStatusAr } from "../order-status-labels.js";
import { LOCALE } from "../../../../shared/text/locale.js";

export const WHATSAPP_TEMPLATE_KEYS = [
  "orderCreated",
  "courierDispatched",
  "orderCompleted",
] as const;
type WhatsappTemplateKey = (typeof WHATSAPP_TEMPLATE_KEYS)[number];
/** ق-552: what an order's customer may be sent — his merchant's words, or the platform's. */
export type CustomerMessageKey = WhatsappTemplateKey | "noAnswer";
/** What the log names: a message to the customer, or the parcel's facts to who carries it. */
export type SentKey = CustomerMessageKey | "courierParcel";

/** camelCase in JSON/API ↔ snake_case in the DB CHECK, mapped here like the rest of the house. */
export const TEMPLATE_DB_KEYS: Record<SentKey, string> = {
  orderCreated: "order_created",
  courierDispatched: "courier_dispatched",
  orderCompleted: "order_completed",
  noAnswer: "no_answer",
  courierParcel: "courier_parcel",
};
export const TEMPLATE_KEY_FROM_DB = Object.fromEntries(
  Object.entries(TEMPLATE_DB_KEYS).map(([camel, snake]) => [snake, camel])
) as Record<string, SentKey>;

const LABELS: Record<SentKey, string> = {
  orderCreated: "تأكيد استلام الطلب",
  courierDispatched: "المندوب في الطريق",
  orderCompleted: "شكر بعد التسليم",
  noAnswer: "لم يجب على الهاتف",
  courierParcel: "بيانات الطلب للمندوب",
};

/**
 * Masculine Arabic defaults (ق-96). `courierDispatched` mirrors the CD-1b
 * outbox wording so the customer reads ONE voice whichever channel reached him.
 */
const TEMPLATE_DEFAULTS: Record<WhatsappTemplateKey, string> = {
  orderCreated:
    "مرحباً {{اسم_الزبون}}، استلمنا طلبك {{رقم_الطلب}} من {{اسم_المتجر}} بمبلغ {{المبلغ}}. يرجى الرد بكلمة «تأكيد» لنباشر التجهيز.\n{{رابط_التتبع}}",
  courierDispatched:
    "خرج طلبك {{رقم_الطلب}} من {{اسم_المتجر}} مع {{اسم_المندوب}} وهو الآن في طريقه إليك.\nيرجى تجهيز مبلغ الدفع عند الاستلام: {{المبلغ}}.\n{{رابط_التتبع}}",
  orderCompleted:
    "شكراً لك {{اسم_الزبون}}! تم تسليم طلبك {{رقم_الطلب}} من {{اسم_المتجر}}. يسعدنا خدمتك مجدداً.",
};

const NO_ANSWER = [
  "مرحباً {{اسم_الزبون}}، اتصلنا بك بخصوص طلبك {{رقم_الطلب}} من {{اسم_المتجر}} ولم تجب.",
  "متى يناسبك أن نتصل بك؟",
].join("\n");

/** The variables a template may use — anything else in a saved template is a 422. */
const TEMPLATE_VARIABLES = [
  "اسم_الزبون",
  "رقم_الطلب",
  "اسم_المتجر",
  "المبلغ",
  "اسم_المندوب",
  "رابط_التتبع",
] as const;

const WHATSAPP_TEMPLATE_MAX_LENGTH = 1000;

const money = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

/** Tolerant read with code defaults — the courierDispatch idiom. */
export function normalizeWhatsappTemplates(
  configuration: unknown
): Record<WhatsappTemplateKey, string> {
  const block =
    configuration && typeof configuration === "object" && !Array.isArray(configuration)
      ? (configuration as Record<string, unknown>).whatsappTemplates
      : undefined;
  const stored =
    block && typeof block === "object" && !Array.isArray(block)
      ? (block as Record<string, unknown>)
      : {};
  const templates = {} as Record<WhatsappTemplateKey, string>;
  for (const key of WHATSAPP_TEMPLATE_KEYS) {
    const value = stored[key];
    templates[key] = typeof value === "string" && value.trim() ? value : TEMPLATE_DEFAULTS[key];
  }
  return templates;
}

/**
 * Validates the PUT body's `whatsappTemplates` block: allow-listed keys, string
 * values, length cap, and the {{token}} allow-list. Returns the block to store —
 * an empty/whitespace string DELETES the key (revert to the code default).
 */
export function validateWhatsappTemplatesInput(raw: unknown): Record<string, string> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new HttpError(422, "INVALID_INPUT", "قوالب واتساب غير صالحة.");
  }
  const entries = raw as Record<string, unknown>;
  const known: readonly string[] = WHATSAPP_TEMPLATE_KEYS;
  const unknown = Object.keys(entries).find((key) => !known.includes(key));
  if (unknown !== undefined)
    throw new HttpError(422, "INVALID_INPUT", `قالب واتساب غير معروف: ${unknown}`);
  const stored: Record<string, string> = {};
  for (const key of WHATSAPP_TEMPLATE_KEYS) {
    const value = entries[key];
    if (value === undefined) continue;
    if (typeof value !== "string")
      throw new HttpError(422, "INVALID_INPUT", `قالب واتساب «${key}» يجب أن يكون نصاً.`);
    const trimmed = value.trim();
    if (!trimmed) continue; // revert-to-default
    if (trimmed.length > WHATSAPP_TEMPLATE_MAX_LENGTH) {
      throw new HttpError(
        422,
        "INVALID_INPUT",
        `قالب واتساب يجب ألا يتجاوز ${WHATSAPP_TEMPLATE_MAX_LENGTH} حرف.`
      );
    }
    const tokenPattern = /\{\{([^{}]*)\}\}/g;
    let match: RegExpExecArray | null;
    while ((match = tokenPattern.exec(trimmed)) !== null) {
      const token = (match[1] ?? "").trim();
      if (!TEMPLATE_VARIABLES.includes(token as (typeof TEMPLATE_VARIABLES)[number])) {
        throw new HttpError(422, "INVALID_INPUT", `كلمة غير معروفة في القالب: {{${token}}}`);
      }
    }
    stored[key] = trimmed;
  }
  return stored;
}

export type RenderContext = {
  customerName: string;
  orderNumber: string;
  storeName: string;
  storeSlug: string;
  totalIqd: number;
  /** Who carries it, as typed at the handover; nobody named is «مندوب التوصيل» (ق-510). */
  courierName: string | null;
  /**
   * Review batch 4, م-٣: when set, {{المبلغ}} is the cash still owed at the door, and a line
   * that names it is dropped when nothing is owed — a paid order is never asked to pay again.
   */
  cashIqd?: number;
};

/**
 * Allow-listed substitution. The tracking link is `publicUrl` of the CD-1a
 * two-secret page — and when no public base URL is configured, the WHOLE line
 * holding the token is dropped rather than shipping a relative path.
 */
function renderWhatsappTemplate(template: string, context: RenderContext): string {
  const trackingUrl = publicUrl(`/store/${encodeURIComponent(context.storeSlug)}/track`);
  const substitutions: Record<string, string> = {
    اسم_الزبون: context.customerName,
    رقم_الطلب: context.orderNumber,
    اسم_المتجر: context.storeName,
    المبلغ: `${money.format(context.cashIqd ?? context.totalIqd)} د.ع`,
    اسم_المندوب: context.courierName?.trim() || "مندوب التوصيل",
    رابط_التتبع: trackingUrl ?? "",
  };
  const lines = template.split("\n").flatMap((line) => {
    if (!trackingUrl && line.includes("{{رابط_التتبع}}")) return [];
    if (context.cashIqd === 0 && line.includes("{{المبلغ}}")) return [];
    return [
      line.replace(
        /\{\{([^{}]*)\}\}/g,
        (whole, name: string) => substitutions[name.trim()] ?? whole
      ),
    ];
  });
  return lines.join("\n").trim();
}

/** The courier message speaks of the cash still owed; the others of the order's amount. */
function contextFor(
  key: CustomerMessageKey,
  order: Parameters<typeof cashToCollectIqd>[0],
  context: RenderContext
): RenderContext {
  return key === "courierDispatched" ? { ...context, cashIqd: cashToCollectIqd(order) } : context;
}

/** ق-525: nobody carries a pick-up — the courier's message is «طلبك جاهز» for it. */
const READY = "out_for_delivery";
const READY_WORDS =
  "طلبك {{رقم_الطلب}} جاهز للاستلام من {{اسم_المتجر}}.\nالمبلغ عند الاستلام: {{المبلغ}}.\n{{رابط_التتبع}}";
const isReady = (key: SentKey, { fulfilment }: { fulfilment: string }) =>
  key === "courierDispatched" && fulfilment === "pickup";

/** What the message, or its line in the log, is called on this order. */
export const messageLabel = (key: SentKey, order: { fulfilment: string }) =>
  isReady(key, order) ? orderStatusAr(READY, true) : LABELS[key];

/** The message as the customer will read it. */
export function customerMessage(
  key: CustomerMessageKey,
  templates: Record<WhatsappTemplateKey, string>,
  order: Parameters<typeof cashToCollectIqd>[0] & { fulfilment: string },
  context: RenderContext
): string {
  const words = key === "noAnswer" ? NO_ANSWER : templates[key];
  return renderWhatsappTemplate(
    isReady(key, order) ? READY_WORDS : words,
    contextFor(key, order, context)
  );
}
