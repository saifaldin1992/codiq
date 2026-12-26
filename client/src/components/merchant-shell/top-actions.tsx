/**
 * Ideas study ل-1 — the dashboard's top bar: «+ إنشاء سريع» and «كلّ الأقسام» on a wide screen
 * (a phone has them on the bar at its foot, ق-407), «ساعدني» (ق-499), and «يحتاج متابعة» with the
 * number of things waiting and where each one is. The search stands beside them.
 */
import { BellDot, LayoutGrid } from "lucide-react";
import { useState } from "react";
import { t } from "@/i18n";
import { HelpButton } from "@/components/help/help-beside";
import { MessageArrived } from "./message-arrived";
import { PANEL, PANEL_ROW, QuickAddTop } from "./quick-add";
import {
  ATTENTION_KEYS,
  ATTENTION_PATHS,
  attentionTotal,
  type AttentionCounts,
} from "@/lib/store-attention";
import { Badge } from "@/components/ui/badge";
import { ON_BAR } from "@/components/dashboard-shell/on-bar";
import { Button } from "@/components/ui/button";
import { useDismiss } from "@/hooks/useDismiss";
import { num } from "@/lib/locale";

export function MerchantTopActions(props: {
  counts: AttentionCounts | null;
  go: (path: string) => void;
  onSections: () => void;
  help: { open: boolean; onToggle: () => void };
}) {
  const { counts, go } = props;
  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <MessageArrived counts={counts} go={go} />
      <QuickAddTop go={go} />
      <HelpButton {...props.help} />
      {counts ? <Attention counts={counts} go={go} /> : null}
      <Button
        variant="outline"
        size="xs"
        type="button"
        className={`max-lg:hidden ${ON_BAR}`}
        data-testid="top-all-sections"
        onClick={props.onSections}
      >
        <LayoutGrid className="h-4 w-4" />
        {t("shell.sections.title")}
      </Button>
    </div>
  );
}

function Attention({ counts, go }: { counts: AttentionCounts; go: (path: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  const total = attentionTotal(counts);
  const pick = (path: string) => {
    setOpen(false);
    go(path);
  };
  return (
    <div ref={box} className="relative">
      <Button
        variant="outline"
        size="xs"
        type="button"
        aria-expanded={open}
        data-testid="top-attention"
        aria-label={t("shell.attention.title")}
        onClick={() => setOpen((shown) => !shown)}
        className={ON_BAR}
      >
        <BellDot className={`h-4 w-4 ${total ? "lg:text-codiq-danger" : ""}`} />
        <span className="hidden lg:inline">{t("shell.attention.title")}</span>
        <Badge tone={total ? "danger" : "neutral"} size="sm" className="tabular-nums">
          {num(total)}
        </Badge>
      </Button>
      {open ? <AttentionPanel counts={counts} pick={pick} /> : null}
    </div>
  );
}

function AttentionPanel(props: { counts: AttentionCounts; pick: (path: string) => void }) {
  return (
    <div className={`${PANEL} left-0 top-full mt-2`} role="menu">
      {ATTENTION_KEYS.filter((key) => props.counts[key] !== undefined).map((key) => (
        <button
          key={key}
          type="button"
          role="menuitem"
          className={PANEL_ROW}
          onClick={() => props.pick(ATTENTION_PATHS[key])}
        >
          {t(`shell.attention.${key}`)}
          <span className="tabular-nums text-codiq-text-muted">{num(props.counts[key] ?? 0)}</span>
        </button>
      ))}
      {attentionTotal(props.counts) === 0 ? (
        <p className="px-3 py-2 text-xs text-codiq-text-muted">{t("shell.attention.clear")}</p>
      ) : null}
    </div>
  );
}
