/**
 * The orders workspace — whatsapp. Split verbatim from OrderWorkspace.tsx (review batch 7, ت-٢);
 * OrderWorkspace.tsx re-exports what it always exported.
 */
import { t } from "@/i18n";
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
import { Badge } from "@/components/ui/badge";
import { SelectField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { useMay } from "@/lib/may";

/**
 * WA-1 (ق-131/ق-139) — «التواصل عبر واتساب». The server renders everything:
 * message bodies from the store's templates, the ready-made wa.me links, and
 * the readiness verdict — this panel parses NOTHING (no phone logic client-side).
 * The action is a plain anchor on the user gesture so WhatsApp opens without a
 * popup blocker in the way; the audit POST rides alongside the navigation.
 * Merchant scope only — the platform overview stays a read-only mirror. Writing is for whoever
 * holds `orders.update` (ق-493); the others read what was sent.
 */
type WhatsappPanel = {
  orderId: string;
  recipientPhone: string | null;
  waReady: boolean;
  reason: "no_phone" | "invalid_phone" | "disputed" | null;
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
  courierName,
}: {
  scope: Extract<Scope, { kind: "merchant" }>;
  orderId: string;
  orderStatus: OrderStatus;
  courierName: string | null;
}) {
  const [panel, setPanel] = useState<WhatsappPanel | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const mayWrite = useMay()("orders.update");
  // What he picked by hand holds for the state he picked it in; the next state brings its own.
  const [picked, setPicked] = useState<{ key: string; at: OrderStatus } | null>(null);
  const selectedKey =
    picked?.at === orderStatus ? picked.key : defaultWhatsappTemplate(orderStatus);
  const load = useCallback(async () => {
    try {
      setPanel(await api<WhatsappPanel>(`${basePath(scope)}/${orderId}/whatsapp`));
      setFailure(null);
    } catch (error) {
      setFailure(errorMessage(error));
    }
  }, [orderId, scope]);
  // The texts name the state and the courier: the server writes them again when either changes.
  useEffect(() => {
    void load();
  }, [load, orderStatus, courierName]);

  if (failure)
    return (
      <Card as="section" look="lg soft">
        <Notice kind="error">{failure}</Notice>
      </Card>
    );
  if (!panel || (!mayWrite && !panel.sends.length)) return null;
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
    <Card as="section" look="lg soft" data-testid="order-whatsapp-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareText className="h-4 w-4 text-codiq-success" />
          <h3 className="text-base font-bold text-codiq-text">التواصل عبر واتساب</h3>
        </div>
        <Badge tone="neutral" size="lg">
          إرسال يدوي — يفتح تطبيقك برسالة جاهزة
        </Badge>
      </div>
      {!mayWrite ? null : !panel.waReady ? (
        <p className="mt-4 rounded-2xl bg-codiq-canvas px-4 py-3 text-sm leading-7 text-codiq-text-secondary">
          {panel.reason === "disputed" ? (
            t("numberMark.disputed.noMessages")
          ) : panel.reason === "no_phone" ? (
            "لا يوجد رقم هاتف مسجل لهذا الطلب — أُنشئ من الكاشير أو دون رقم."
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
            <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
              المناسبة
            </span>
            <SelectField
              data-testid="order-whatsapp-template"
              value={selected?.key}
              onChange={(event) => setPicked({ key: event.target.value, at: orderStatus })}
            >
              {panel.templates.map((template) => (
                <option key={template.key} value={template.key}>
                  {template.label}
                </option>
              ))}
            </SelectField>
          </label>
          <div className="rounded-2xl bg-codiq-success-soft p-3.5 text-sm leading-7 text-codiq-success">
            <p className="mb-1 text-[11px] font-bold text-codiq-success">
              نص الرسالة كما سيصل الزبون — إلى{" "}
              <span dir="ltr" className="inline-block">
                {panel.recipientPhone}
              </span>
            </p>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{selected?.body}</p>
          </div>
          {selected?.waUrl ? (
            <a
              data-testid="order-whatsapp-open"
              href={selected.waUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => recordSend(selected.key)}
              className="inline-flex items-center gap-2 rounded-xl bg-codiq-success px-5 py-2.5 text-sm font-bold text-codiq-on-fill transition hover:bg-codiq-success"
            >
              <MessageSquareText className="h-4 w-4" /> أرسل عبر واتساب
            </a>
          ) : null}
        </div>
      )}
      {panel.sends.length ? (
        <div className="mt-4 border-t border-codiq-border pt-3">
          <p className="text-[11px] font-bold text-codiq-text-muted">آخر الإرسالات</p>
          <ul
            data-testid="order-whatsapp-sends"
            className="mt-2 space-y-1.5 text-xs leading-6 text-codiq-text-secondary"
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
    </Card>
  );
}
