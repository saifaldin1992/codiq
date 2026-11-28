/**
 * The orders workspace — whatsapp. Split verbatim from OrderWorkspace.tsx (review batch 7, ت-٢);
 * OrderWorkspace.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect } from "react";
import { MessageSquareText } from "lucide-react";
import {
  type OrderStatus,
  type Scope,
  api,
  basePath,
  errorMessage,
  Notice,
  formatDate,
} from "./shared";

/**
 * WA-1 (ق-131/ق-139) — «التواصل عبر واتساب». The server renders everything:
 * message bodies from the store's templates, the ready-made wa.me links, and
 * the readiness verdict — this panel parses NOTHING (no phone logic client-side).
 * The action is a plain anchor on the user gesture so WhatsApp opens without a
 * popup blocker in the way; the audit POST rides alongside the navigation.
 * Merchant scope only — the platform overview stays a read-only mirror. The
 * button renders for every merchant-scope actor and the SERVER refuses a staff
 * member without orders.update («الواجهة تعرض فقط ولا تقرر»).
 */
type WhatsappPanel = {
  orderId: string;
  recipientPhone: string | null;
  waReady: boolean;
  reason: "no_phone" | "invalid_phone" | null;
  templates: Array<{ key: string; label: string; body: string; waUrl: string | null }>;
  sends: Array<{
    id: string;
    templateKey: string;
    actorKind: string;
    actorName: string | null;
    createdAt: string;
  }>;
};

function defaultWhatsappTemplate(status: OrderStatus): string {
  if (status === "out_for_delivery") return "courierDispatched";
  if (status === "completed" || status === "returned") return "orderCompleted";
  return "orderCreated";
}

export function OrderWhatsappPanel({
  scope,
  orderId,
  orderStatus,
}: {
  scope: Extract<Scope, { kind: "merchant" }>;
  orderId: string;
  orderStatus: OrderStatus;
}) {
  const [panel, setPanel] = useState<WhatsappPanel | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string>(() =>
    defaultWhatsappTemplate(orderStatus)
  );
  const load = useCallback(async () => {
    try {
      setPanel(await api<WhatsappPanel>(`${basePath(scope)}/${orderId}/whatsapp`));
    } catch (error) {
      setFailure(errorMessage(error));
    }
  }, [orderId, scope]);
  useEffect(() => {
    void load();
  }, [load]);

  if (failure)
    return (
      <section className="rounded-[24px] bg-[var(--codiq-surface)] p-5 shadow-sm">
        <Notice kind="error">{failure}</Notice>
      </section>
    );
  if (!panel) return null;
  const selected =
    panel.templates.find((template) => template.key === selectedKey) ?? panel.templates[0];

  function recordSend(templateKey: string) {
    // Fire-and-record beside the anchor's own navigation: the server re-renders
    // and stores what IT rendered; a failure surfaces without blocking WhatsApp.
    void api<{ send: WhatsappPanel["sends"][number] }>(
      `${basePath(scope)}/${orderId}/whatsapp/sends`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ templateKey }),
      }
    )
      .then(() => load())
      .catch((error) => setFailure(errorMessage(error)));
  }

  return (
    <section
      data-testid="order-whatsapp-panel"
      className="rounded-[24px] bg-[var(--codiq-surface)] p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareText className="h-4 w-4 text-[var(--codiq-success)]" />
          <h3 className="text-base font-bold text-[var(--codiq-text)]">التواصل عبر واتساب</h3>
        </div>
        <span className="rounded-full bg-[var(--codiq-neutral-soft)] px-3 py-1 text-[11px] font-bold text-[var(--codiq-text-secondary)]">
          إرسال يدوي — يفتح تطبيقك برسالة جاهزة
        </span>
      </div>
      {!panel.waReady ? (
        <p className="mt-4 rounded-2xl bg-[var(--codiq-canvas)] px-4 py-3 text-sm leading-7 text-[var(--codiq-text-secondary)]">
          {panel.reason === "no_phone" ? (
            "لا يوجد رقم هاتف مسجل لهذا الطلب — أُنشئ من نقطة البيع أو دون رقم."
          ) : (
            <>
              رقم الهاتف المسجل غير صالح للإرسال:{" "}
              <span dir="ltr" className="inline-block font-semibold">
                {panel.recipientPhone}
              </span>
            </>
          )}
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-[var(--codiq-text-secondary)]">
              المناسبة
            </span>
            <select
              data-testid="order-whatsapp-template"
              value={selected?.key}
              onChange={(event) => setSelectedKey(event.target.value)}
              className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2.5 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]"
            >
              {panel.templates.map((template) => (
                <option key={template.key} value={template.key}>
                  {template.label}
                </option>
              ))}
            </select>
          </label>
          <div className="rounded-2xl bg-[var(--codiq-success-soft)] p-3.5 text-sm leading-7 text-[var(--codiq-success)]">
            <p className="mb-1 text-[11px] font-bold text-[var(--codiq-success)]">
              نص الرسالة كما سيصل الزبون — إلى{" "}
              <span dir="ltr" className="inline-block">
                {panel.recipientPhone}
              </span>
            </p>
            <p className="whitespace-pre-wrap">{selected?.body}</p>
          </div>
          {selected?.waUrl ? (
            <a
              data-testid="order-whatsapp-open"
              href={selected.waUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => recordSend(selected.key)}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--codiq-success)] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--codiq-success)]"
            >
              <MessageSquareText className="h-4 w-4" /> أرسل عبر واتساب
            </a>
          ) : null}
        </div>
      )}
      {panel.sends.length ? (
        <div className="mt-4 border-t border-[var(--codiq-border)] pt-3">
          <p className="text-[11px] font-bold text-[var(--codiq-text-muted)]">آخر الإرسالات</p>
          <ul
            data-testid="order-whatsapp-sends"
            className="mt-2 space-y-1.5 text-xs leading-6 text-[var(--codiq-text-secondary)]"
          >
            {panel.sends.slice(0, 5).map((send) => {
              const label =
                panel.templates.find((template) => template.key === send.templateKey)?.label ??
                send.templateKey;
              return (
                <li key={send.id}>
                  «{label}» —{" "}
                  {send.actorName ?? (send.actorKind === "staff" ? "موظف المتجر" : "التاجر")} ·{" "}
                  {formatDate(send.createdAt)}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
