/**
 * «محتوى السوق» — the market's front page and editorial content: home block order,
 * scheduled banners (views and taps), collections and discount events, malls, the
 * category tree. Everything saves through /api/platform/market/* (brand.manage).
 */
import { useState } from "react";
import { ChipTabs } from "@/components/ui/chip";
import { Notice } from "@/components/ui/notice";
import { BannersTab } from "./market-content/BannersTab";
import { CategoriesTab } from "./market-content/CategoriesTab";
import { CollectionsTab } from "./market-content/CollectionsTab";
import { HomeTab } from "./market-content/HomeTab";
import { MallsTab } from "./market-content/MallsTab";
import { MarketDoor } from "./platform-market/market-door";

// ت-١: Baghdad hours
type Tab = "home" | "banners" | "collections" | "malls" | "categories";

const TABS: { id: Tab; label: string }[] = [
  { id: "home", label: "الواجهة" },
  { id: "banners", label: "البنرات" },
  { id: "collections", label: "المجموعات والخصومات" },
  { id: "malls", label: "المولات" },
  { id: "categories", label: "الفئات" },
];

export function PlatformMarketContentPanel() {
  const [tab, setTab] = useState<Tab>("home");
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const report = {
    ok: (message: string) => {
      setNotice(message);
      setFailure(null);
    },
    fail: (message: string) => {
      setFailure(message);
      setNotice(null);
    },
  };
  const choose = (next: typeof tab) => {
    setTab(next);
    setFailure(null);
    setNotice(null);
  };
  return (
    <div className="max-w-[1030px] space-y-4" data-testid="platform-market-content">
      <MarketDoor />
      <div className="flex flex-wrap gap-2">
        <ChipTabs entries={TABS} chosen={tab} onChoose={choose} testId="market-content-tab" />
        <a
          href="/market"
          target="_blank"
          rel="noopener noreferrer"
          className="self-center text-sm font-bold text-codiq-accent"
        >
          افتح السوق
        </a>
      </div>
      <Notice tone="danger" testId="market-content-error">{failure}</Notice>
      <Notice tone="success" testId="market-content-notice">{notice}</Notice>
      {tab === "home" ? (
        <HomeTab report={report} />
      ) : tab === "banners" ? (
        <BannersTab report={report} />
      ) : tab === "collections" ? (
        <CollectionsTab report={report} />
      ) : tab === "malls" ? (
        <MallsTab report={report} />
      ) : (
        <CategoriesTab report={report} />
      )}
    </div>
  );
}
