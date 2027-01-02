/**
 * What a row of the platform's log says beyond its title: what it was about, by name, and what
 * changed from what to what — in words, never the codes the server keeps (ق-498).
 */
import "@/i18n/for-audit-facts"; // first: its words
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { arMailEvents } from "@/i18n/ar-mail";
import { ROLE_LABELS } from "@/config/platform-permission-labels";
import { iqd, num } from "@/lib/locale";
import { planTitle } from "@shared/plans/plan-name";
import type { PlatformAuditAction } from "@shared/platform/audit-actions";

type Facts = Record<string, unknown>;
export type AuditEvent = {
  id: string;
  entityLabel: string;
  action: PlatformAuditAction;
  actorKind: string;
  actorLabel: string;
  metadata: unknown;
  createdAt: string;
};

const isFacts = (value: unknown): value is Facts =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const count = (value: unknown) => (typeof value === "number" ? value : null);

/** The word of a stored code; one this screen has no word for is left out, not shown raw. */
function word(group: "state" | "store" | "incident", code: unknown): string | null {
  const key = `audit.${group}.${String(code).toLowerCase()}`;
  const found = t(key as MessageKey);
  return found === key ? null : found;
}

function changed(from: string | null, to: string | null): string | null {
  if (!to) return null;
  return from && from !== to ? t("audit.change", { from, to }) : t("audit.now", { to });
}

/** A saved setting as people read it: a number in Arabic digits, a switch by its word. */
function setting(value: unknown): string {
  if (typeof value === "boolean") return t(value ? "audit.on" : "audit.off");
  if (typeof value === "number") return num(value);
  if (Array.isArray(value)) return value.map(setting).join(t("audit.and")) || t("audit.unset");
  return text(value) ?? t("audit.unset");
}

const PARTS: Record<string, MessageKey> = {
  isBrand: "audit.markBrand",
  boostedUntil: "audit.markBoosted",
  ambassadorUntil: "audit.markAmbassador",
  marketingDailyCap: "audit.capMarketing",
  operationalDailyCap: "audit.capOrders",
  operationalRecipientDailyCap: "audit.capRecipient",
  orderMail: "audit.orderMail",
};

/** Each part of a group that changed, and from what to what. */
function parts(before: Facts, after: Facts): string {
  const shown = (value: unknown) =>
    typeof value === "number" ? num(value) : t(value ? "audit.on" : "audit.off");
  return Object.keys(after)
    .filter((part) => PARTS[part] && before[part] !== after[part])
    .map((part) => `${t(PARTS[part])}: ${changed(shown(before[part]), shown(after[part]))}`)
    .join(t("audit.and"));
}

function settingChanged(facts: Facts): string | null {
  if (facts.setting === "market_flags" || facts.setting === "messaging_caps") {
    const what = t(facts.setting === "market_flags" ? "audit.marks" : "audit.caps");
    if (!isFacts(facts.before) || !isFacts(facts.after)) return what;
    return parts(facts.before, facts.after) || what;
  }
  if (facts.key === "market.commission_bps") {
    const rate = (bps: unknown) => {
      const value = count(bps);
      return value === null ? null : t("count.percent", { n: value / 100 });
    };
    return changed(rate(facts.before), rate(facts.after));
  }
  return "after" in facts ? changed(setting(facts.before), setting(facts.after)) : null;
}

function storeChanged(facts: Facts): string | null {
  if (facts.scope === "market_listing") {
    const said: Record<string, MessageKey> = {
      list: "audit.marketListed",
      reject: "audit.marketRejected",
      delist: "audit.marketDelisted",
    };
    const key = said[String(facts.decision)];
    return key ? withReason(t(key), facts.note) : null;
  }
  if (facts.scope === "brand_agency") {
    const said = { approve: "audit.agencyYes", reject: "audit.agencyNo" } as const;
    const key = said[facts.decision as keyof typeof said] ?? "audit.agencyBack";
    return withReason(t(key, { name: text(facts.brandName) ?? "" }), facts.note);
  }
  if (facts.scope === "identity_verification")
    return withReason(
      t(facts.decision === "reject" ? "audit.identityNo" : "audit.identityYes"),
      facts.note
    );
  return withReason(
    changed(word("store", facts.before), word("store", facts.after)),
    facts.message
  );
}

function withReason(said: string | null, reason: unknown): string | null {
  const why = text(reason);
  const line = [said, why ? t("audit.reason", { text: why }) : null].filter(Boolean).join(" — ");
  return line || null;
}

const stateOf = (value: unknown) => word("state", isFacts(value) ? value.state : value);
const money = (key: MessageKey, value: unknown) => {
  const amount = count(value);
  return amount === null ? null : t(key, { amount: iqd(amount) });
};
const either = (value: unknown, words: Record<string, MessageKey>) => {
  const key = words[String(value)];
  return key ? t(key) : null;
};

function staffChanged(facts: Facts): string | null {
  const role = ROLE_LABELS[facts.roleCode as keyof typeof ROLE_LABELS];
  const account = either(facts.isActive, { true: "audit.accountOn", false: "audit.accountOff" });
  return (
    [role ? t("audit.role", { name: role }) : null, account].filter(Boolean).join(t("audit.and")) ||
    null
  );
}

function planDecided(facts: Facts): string | null {
  const name = text(facts.planName);
  const yes = facts.decision === "approve";
  if (!name) return t(yes ? "audit.approved" : "audit.rejected");
  return t(yes ? "audit.planApproved" : "audit.planRejected", { name: planTitle(name) });
}

const planNamed = (facts: Facts) => {
  const name = text(facts.planName);
  return name ? planTitle(name) : null;
};

const DETAIL: Partial<Record<PlatformAuditAction, (facts: Facts) => string | null>> = {
  registration_decided: ({ decision }) =>
    either(decision, {
      approved: "audit.approved",
      rejected: "audit.rejected",
      pending: "audit.reopened",
    }),
  registration_mode_changed: ({ mode }) =>
    either(mode, { manual: "audit.manual", auto: "audit.auto" }),
  merchant_suspended: ({ reason }) => withReason(null, reason),
  subscription_assigned: planNamed,
  subscription_payment_recorded: (facts) =>
    [planNamed(facts), money("audit.sum", facts.amountIqd)].filter(Boolean).join(t("audit.and")) ||
    null,
  subscription_payment_corrected: (facts) =>
    withReason(money("audit.sum", facts.amountIqd), facts.reason),
  merchant_payment_recorded: (facts) => money("audit.sum", facts.amountIqd),
  merchant_payment_corrected: (facts) =>
    withReason(money("audit.sum", facts.amountIqd), facts.reason),
  plan_updated: ({ archived }) =>
    either(archived, { true: "audit.archived", false: "audit.unarchived" }),
  upgrade_request_decided: planDecided,
  settlement_created: (facts) => money("audit.net", facts.netPayoutIqd),
  adjustment_created: (facts) => money("audit.commission", facts.commissionIqd),
  staff_created: staffChanged,
  staff_updated: staffChanged,
  service_state_changed: ({ before, after }) => changed(stateOf(before), stateOf(after)),
  capability_state_changed: ({ before, after }) => changed(stateOf(before), stateOf(after)),
  availability_override_set: ({ state, reason }) =>
    withReason(changed(null, stateOf(state)), reason),
  store_status_changed: storeChanged,
  incident_updated: ({ from, to, message }) =>
    withReason(changed(word("incident", from), word("incident", to)), message),
  incident_resolved: ({ message }) => withReason(null, message),
  setting_changed: settingChanged,
  message_report_decided: ({ decision }) =>
    either(decision, { removed: "audit.reportRemoved", dismissed: "audit.reportKept" }),
  broadcast_sent: ({ recipients }) => {
    const n = count(recipients);
    return n === null ? null : t("audit.recipients", { n });
  },
  market_win_decided: ({ status }) =>
    either(status, { delivered: "audit.prizeDelivered", cancelled: "audit.prizeCancelled" }),
  mail_resent: ({ count: sent }) => {
    const n = count(sent);
    return n === null ? null : t("audit.messages", { n });
  },
};

export function auditDetail(event: AuditEvent): string | null {
  return DETAIL[event.action]?.(isFacts(event.metadata) ? event.metadata : {}) ?? null;
}

/** What it was done to, by name: the server's label without the code some of them end with. */
export function auditSubject(event: AuditEvent): string {
  const facts = isFacts(event.metadata) ? event.metadata : {};
  if (event.action === "feature_flag_changed") {
    const after = isFacts(facts.after) ? facts.after.description : null;
    return text(facts.description) ?? text(after) ?? t("audit.feature");
  }
  // The mail of one kind is labelled by its kind; the button that resends all of it, by its words.
  if (event.action === "mail_resent") return arMailEvents[event.entityLabel] ?? event.entityLabel;
  if (event.action === "adjustment_created") return t("audit.order", { n: event.entityLabel });
  return event.entityLabel.replace(/ — [A-Za-z_.]+$/, "");
}
