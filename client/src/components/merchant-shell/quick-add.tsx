/**
 * «+ إنشاء سريع» (ideas study ل-1): an order by hand, a product or a customer, from any page. On
 * a wide screen it stands on the top bar; on a phone it is the green button in the middle of the
 * bar at the foot (ق-407).
 */
import { Plus } from "lucide-react";
import { useState } from "react";
import { ON_BAR } from "@/components/dashboard-shell/on-bar";
import { Button } from "@/components/ui/button";
import { useDismiss } from "@/hooks/useDismiss";
import { t } from "@/i18n";

const QUICK = [
  { key: "order", path: "/merchant/dashboard/orders/manual" },
  { key: "product", path: "/merchant/dashboard/products/add" },
  { key: "customer", path: "/merchant/dashboard/customers/add" },
] as const;

export const PANEL =
  "absolute z-40 min-w-52 rounded-2xl border border-codiq-border bg-codiq-surface p-1.5 shadow-lg";
export const PANEL_ROW = [
  "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-right text-xs",
  "font-semibold text-codiq-text hover:bg-codiq-canvas",
].join(" ");

function QuickPanel(props: { pick: (path: string) => void; className: string }) {
  return (
    <div className={`${PANEL} ${props.className}`} role="menu">
      {QUICK.map((item) => (
        <button
          key={item.key}
          type="button"
          role="menuitem"
          className={PANEL_ROW}
          onClick={() => props.pick(item.path)}
        >
          {t(`shell.quick.${item.key}`)}
        </button>
      ))}
    </div>
  );
}

function useQuickPanel(go: (path: string) => void) {
  const [open, setOpen] = useState(false);
  const pick = (path: string) => {
    setOpen(false);
    go(path);
  };
  const box = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  return { box, open, toggle: () => setOpen((shown) => !shown), pick };
}

export function QuickAddTop({ go }: { go: (path: string) => void }) {
  const { box, open, toggle, pick } = useQuickPanel(go);
  return (
    <div ref={box} className="relative max-lg:hidden">
      <Button
        variant="outline"
        size="xs"
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className={ON_BAR}
      >
        <Plus className="h-4 w-4" />
        {t("shell.quick.title")}
      </Button>
      {open ? <QuickPanel pick={pick} className="left-0 top-full mt-2" /> : null}
    </div>
  );
}

const ROUND =
  "relative mx-auto mt-1.5 flex bg-codiq-vivid text-codiq-on-vivid shadow-md hover:bg-codiq-vivid";

export function QuickAddBar({ go }: { go: (path: string) => void }) {
  const { box, open, toggle, pick } = useQuickPanel(go);
  return (
    <div ref={box} className="relative">
      {/* A tap anywhere else closes it. */}
      {open ? <div className="fixed inset-0" onClick={toggle} aria-hidden /> : null}
      <Button
        type="button"
        size="icon-lg"
        aria-label={t("shell.quick.title")}
        aria-expanded={open}
        onClick={toggle}
        className={ROUND}
      >
        <Plus className={`size-6 transition-transform ${open ? "rotate-45" : ""}`} />
      </Button>
      {open ? (
        <QuickPanel pick={pick} className="bottom-full left-1/2 mb-3 -translate-x-1/2" />
      ) : null}
    </div>
  );
}
