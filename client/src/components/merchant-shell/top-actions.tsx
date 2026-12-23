/**
 * Ideas study ل-1 — the dashboard's top bar: «+ إنشاء سريع» (a product or a customer, from any
 * page), «يحتاج متابعة» with the number of things waiting and where each one is, then the
 * search that was already there. A manual order joins the quick menu when ج-1 is built.
 */
import { BellDot, Plus } from "lucide-react";
import { useState } from "react";
import { t } from "@/i18n";
import { AllSectionsButton } from "./all-sections";
import { MessageArrived } from "./message-arrived";
import {
  ATTENTION_KEYS,
  ATTENTION_PATHS,
  attentionTotal,
  type AttentionCounts,
} from "@/lib/store-attention";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const QUICK = [
  { key: "product", path: "/merchant/dashboard/products/add" },
  { key: "customer", path: "/merchant/dashboard/customers/add" },
] as const;

type Props = { counts: AttentionCounts | null; go: (path: string) => void };

const pill =
  "flex items-center gap-1.5 rounded-full border border-codiq-border bg-codiq-surface px-3 py-1.5 text-xs font-bold text-codiq-text-secondary hover:border-codiq-accent hover:text-codiq-accent";
const panel =
  "absolute left-0 top-full z-40 mt-2 min-w-52 rounded-2xl border border-codiq-border bg-codiq-surface p-1.5 shadow-lg";
const row =
  "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-right text-xs font-semibold text-codiq-text hover:bg-codiq-canvas";

export function MerchantTopActions({ counts, go }: Props) {
  const [open, setOpen] = useState<"" | "create" | "attention">("");
  const toggle = (which: "create" | "attention") => setOpen(open === which ? "" : which);
  const pick = (path: string) => {
    setOpen("");
    go(path);
  };
  const total = attentionTotal(counts);
  return (
    <div className="relative flex items-center gap-2">
      <MessageArrived counts={counts} go={go} />
      <Button
        variant="outline"
        size="xs"
        type="button"
        aria-expanded={open === "create"}
        aria-label={t("shell.quick.title")}
        onClick={() => toggle("create")}
      >
        <Plus className="h-4 w-4" />
        <span className="hidden sm:inline">{t("shell.quick.title")}</span>
      </Button>
      {counts ? (
        <Button
          variant="outline"
          size="xs"
          type="button"
          aria-expanded={open === "attention"}
          data-testid="top-attention"
          aria-label={t("shell.attention.title")}
          onClick={() => toggle("attention")}
        >
          <BellDot className={`h-4 w-4 ${total ? "text-codiq-danger" : ""}`} />
          <span className="hidden sm:inline">{t("shell.attention.title")}</span>
          <Badge tone="neutral" size="sm" className="tabular-nums">
            {total}
          </Badge>
        </Button>
      ) : null}
      <AllSectionsButton className={pill} go={go} />
      {open === "create" ? (
        <div className={panel} role="menu">
          {QUICK.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              className={row}
              onClick={() => pick(item.path)}
            >
              {t(`shell.quick.${item.key}`)}
            </button>
          ))}
        </div>
      ) : null}
      {open === "attention" && counts ? <AttentionPanel counts={counts} pick={pick} /> : null}
    </div>
  );
}

function AttentionPanel(props: { counts: AttentionCounts; pick: (path: string) => void }) {
  return (
    <div className={panel} role="menu">
      {ATTENTION_KEYS.filter((key) => props.counts[key] !== undefined).map((key) => (
        <button
          key={key}
          type="button"
          role="menuitem"
          className={row}
          onClick={() => props.pick(ATTENTION_PATHS[key])}
        >
          {t(`shell.attention.${key}`)}
          <span className="tabular-nums text-codiq-text-muted">{props.counts[key]}</span>
        </button>
      ))}
      {attentionTotal(props.counts) === 0 ? (
        <p className="px-3 py-2 text-xs text-codiq-text-muted">{t("shell.attention.clear")}</p>
      ) : null}
    </div>
  );
}
