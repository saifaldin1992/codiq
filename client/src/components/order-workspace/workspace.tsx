/**
 * The orders workspace — workspace. Split verbatim from OrderWorkspace.tsx (review batch 7, ت-٢);
 * OrderWorkspace.tsx re-exports what it always exported.
 */
import { CircleAlert } from "lucide-react";
import { type Scope, type Mode, Notice } from "./shared";
import { OrderDetail } from "./detail";
import { OrderList } from "./list";

export function OrderWorkspace({
  scope,
  mode,
  navigate,
}: {
  scope: Scope;
  mode: Mode;
  navigate: (path: string) => void;
}) {
  if (scope.kind === "merchant" && !scope.storeSlug)
    return (
      <Notice kind="error">
        <div className="flex items-center gap-2">
          <CircleAlert className="h-4 w-4" />
          اختر متجراً عبر مسار لوحة التاجر المقيد بـ`store-slug` قبل قراءة الطلبات.
        </div>
      </Notice>
    );
  return mode.kind === "detail" ? (
    <OrderDetail scope={scope} mode={mode} navigate={navigate} />
  ) : (
    <OrderList scope={scope} mode={mode} navigate={navigate} />
  );
}
