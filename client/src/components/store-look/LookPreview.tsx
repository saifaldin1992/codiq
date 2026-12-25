/**
 * م-2, ق-509 — «هكذا يراها زبونك»: the look being tried, before it is saved. The stores' palette
 * and the colour above it are set on this frame only (CSS variables inherit), so the dashboard
 * around it keeps Codiq's own look, by day and by night.
 */
import { useState, type CSSProperties } from "react";
import { storePalette } from "@shared/storefront/theme";
import { Card } from "@/components/ui/card";
import { ChipTabs } from "@/components/ui/chip";
import { useTheme } from "@/contexts/ThemeContext";
import { arStoreLook as words } from "@/i18n/ar-store-look";
import { fontStack } from "@/lib/store-theme";
import type { Look } from "./look-draft";
import { InvoiceView, LinkView, MailView, PhoneView, StoreView } from "./look-views";

const VIEWS = {
  store: StoreView,
  invoice: InvoiceView,
  mail: MailView,
  link: LinkView,
  phone: PhoneView,
};
type View = keyof typeof VIEWS;
const TABS = (Object.keys(VIEWS) as View[]).map((id) => ({ id, label: words[`tab.${id}`] }));

export function LookPreview({ look }: { look: Look }) {
  const { dark } = useTheme();
  const [view, setView] = useState<View>("store");
  const palette = look.accent ? storePalette(look.accent)?.[dark ? "night" : "day"] : undefined;
  const style = { ...(palette ?? {}), fontFamily: fontStack(look.font) } as CSSProperties;
  const Shown = VIEWS[view];
  return (
    <Card as="section" look="xl" className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-codiq-text">{words.preview}</h2>
        <p className="text-sm leading-7 text-codiq-text-secondary">{words.previewHint}</p>
      </div>
      <ChipTabs entries={TABS} chosen={view} onChoose={setView} testId="look-view" />
      <div
        data-testid="look-preview"
        style={style}
        className={
          "store-colours min-h-72 overflow-hidden rounded-3xl border border-codiq-border " +
          "bg-codiq-canvas text-codiq-text"
        }
      >
        <Shown look={look} />
      </div>
    </Card>
  );
}
