/**
 * MD-2 «الطباعة بنقرة» — بوليصة شحن، فاتورة، وقائمة تجهيز.
 *
 * HTML للطباعة، بلا مكتبة PDF (v1). القرار مقصود: متصفح التاجر يطبع بالفعل إلى
 * PDF وإلى الطابعة، ومكتبة على الخادم كانت ستضيف خطاً ثنائي الاتجاه ثانياً يجب
 * أن يبقى مطابقاً للأول — وهذا بالضبط ما يتصدع بصمت.
 *
 * ما يحكم هذا الملف: الورقة تُقرأ بالعين لا بالفأرة. لا لون خلفي يلتهم الحبر،
 * ولا شيء يعتمد على لون ليُفهم، و`break-inside: avoid` على كل مستند حتى لا
 * يُقَصّ عنوانُ زبون بين صفحتين.
 */
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CircleAlert, LoaderCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useModal } from "@/hooks/useFocusTrap";
import { Label, PickingList, type Sheet } from "@/components/order-print/documents";
import { Invoice } from "@/components/order-print/invoice";
import { usePrintOnly } from "@/components/order-print/print-only";

export type PrintKind = "label" | "invoice" | "picking";
const KIND_LABELS: Record<PrintKind, string> = {
  label: "بوليصة شحن",
  invoice: "فاتورة",
  picking: "قائمة تجهيز",
};


export function OrderPrintSheet({
  storeSlug,
  orderIds,
  kind,
  onClose,
}: {
  storeSlug: string;
  orderIds: string[];
  kind: PrintKind;
  onClose: () => void;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const modal = useModal(KIND_LABELS[kind], onClose);
  const [failure, setFailure] = useState<string | null>(null);
  const ids = useMemo(() => orderIds.join(","), [orderIds]);
  usePrintOnly();

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const response = await fetch(
          `/api/merchant/stores/${encodeURIComponent(storeSlug)}/orders/print/sheet?ids=${encodeURIComponent(ids)}`,
          { credentials: "same-origin" }
        );
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error(body?.error?.message ?? "تعذر تجهيز الطباعة.");
        if (alive) {
          setSheet(body);
          setFailure(null);
        }
      } catch (error) {
        if (alive) setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [storeSlug, ids]);

  return createPortal(
    <div
      {...modal}
      data-print-root
      className="fixed inset-0 z-50 overflow-y-auto bg-codiq-scrim/45 outline-none print:static print:overflow-visible print:bg-codiq-surface">
      <div className="mx-auto my-6 max-w-[820px] rounded-3xl bg-codiq-surface p-5 shadow-xl print:my-0 print:max-w-none print:rounded-none print:p-0 print:shadow-none">
        {/* شريط الأدوات لا يُطبع: الورقة يجب أن تخرج كما يراها الزبون لا كما يراها التاجر. */}
        <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
          <p className="text-sm font-bold text-codiq-accent-strong">
            {KIND_LABELS[kind]} — {orderIds.length} طلب
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={onClose}
              className="rounded-xl text-codiq-text-secondary"
            >
              إغلاق
            </Button>
            <Button
              size="sm"
              onClick={() => window.print()}
              disabled={!sheet}
              className="rounded-xl"
            >
              <Printer className="ml-1 h-4 w-4" /> طباعة
            </Button>
          </div>
        </div>

        {failure ? (
          <p className="flex items-center gap-2 rounded-2xl bg-codiq-danger-soft px-4 py-3 text-sm font-semibold text-codiq-danger print:hidden">
            <CircleAlert className="h-4 w-4" /> {failure}
          </p>
        ) : null}
        {!sheet && !failure ? (
          <p className="text-sm text-codiq-text-muted print:hidden">
            <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> جارٍ التجهيز…
          </p>
        ) : null}

        {sheet ? (
          <div className="space-y-4 text-codiq-text print:space-y-0">
            {kind === "picking" ? (
              <PickingList sheet={sheet} />
            ) : (
              sheet.orders.map((order) =>
                kind === "label" ? (
                  <Label key={order.id} sheet={sheet} order={order} />
                ) : (
                  <Invoice key={order.id} sheet={sheet} order={order} />
                )
              )
            )}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}

/** كل مستند صفحة قائمة بذاتها: عنوان زبون مقصوص بين ورقتين هو طرد ضائع. */
