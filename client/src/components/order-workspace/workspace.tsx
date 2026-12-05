/**
 * The orders workspace — workspace. Split verbatim from OrderWorkspace.tsx (review batch 7, ت-٢);
 * OrderWorkspace.tsx re-exports what it always exported.
 */
import { useMemo } from "react";
import { CircleAlert } from "lucide-react";
import { type Scope, type Mode, Notice } from "./shared";
import { OrderDetail } from "./detail";
import { OrderList } from "./list";

export function OrderWorkspace({
  scope: given,
  mode,
  navigate,
}: {
  scope: Scope;
  mode: Mode;
  navigate: (path: string) => void;
}) {
  // The dashboards build `scope` inline, a new object every render. The order screens load on
  // `scope`, so each re-render (a sidebar opened) reloaded the open order and dropped the note
  // being typed in it. One object per actual scope.
  const storeSlug = given.kind === "merchant" ? given.storeSlug : null;
  const base = given.dashboardBase;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the fields are the identity
  const scope = useMemo(() => given, [given.kind, storeSlug, base]);
  if (scope.kind === "merchant" && !scope.storeSlug)
    return (
      <Notice kind="error">
        <div className="flex items-center gap-2">
          <CircleAlert className="h-4 w-4" />
          اختر متجراً من «متاجري» قبل قراءة الطلبات.
        </div>
      </Notice>
    );
  return mode.kind === "detail" ? (
    <OrderDetail scope={scope} mode={mode} navigate={navigate} />
  ) : (
    <OrderList scope={scope} mode={mode} navigate={navigate} />
  );
}
