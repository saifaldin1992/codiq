/**
 * Platform services and availability — panel. Split verbatim from PlatformServicesPanel.tsx
 * (review batch 7, ت-٣);
 * PlatformServicesPanel.tsx re-exports what it always exported.
 */
import { useState, useCallback } from "react";
import { Power } from "lucide-react";
import { MaintenanceTab, IncidentsTab } from "@/components/PlatformMaintenancePanel";
import { ConfigTab } from "@/components/PlatformConfigPanel";
import { ServicesTab } from "./services";
import { OverridesTab } from "./overrides";
import { FlagsTab } from "./flags";

export function PlatformServicesPanel() {
  const [tab, setTab] = useState<
    "services" | "overrides" | "flags" | "maintenance" | "incidents" | "config"
  >("services");
  const [notice, setNotice] = useState<{ message: string; failed: boolean } | null>(null);
  const notify = useCallback(
    (message: string, failed = false) => setNotice({ message, failed }),
    []
  );
  const tabs: { id: typeof tab; label: string }[] = [
    { id: "services", label: "الخدمات والقدرات" },
    { id: "overrides", label: "التجاوزات" },
    { id: "flags", label: "أعلام الطرح" },
    { id: "maintenance", label: "الصيانة" },
    { id: "incidents", label: "الحوادث" },
    { id: "config", label: "التهيئة" },
  ];
  return (
    <section className="space-y-5" dir="rtl" data-testid="platform-services">
      <div className="rounded-[26px] bg-[var(--codiq-surface)] p-6 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-7">
        <h2 className="flex items-center gap-2 text-xl font-bold text-[var(--codiq-text)]">
          <Power className="h-5 w-5 text-[var(--codiq-accent)]" />
          الخدمات والإتاحة
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--codiq-text-muted)]">
          ما تقدّمه المنصّة، وهل هو متاح الآن ولمن — من هنا كإعدادات لا كود. الأعلى يغلب: قيدُ
          المنصّة فوق التاجر فوق المتجر فوق الحالة الافتراضيّة فوق علم الطرح.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${tab === t.id ? "bg-[var(--codiq-accent)] text-[var(--codiq-brand-ink)]" : "bg-[var(--codiq-neutral-soft)] text-[var(--codiq-text-secondary)]"}`}
              data-testid={`tab-${t.id}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {notice ? (
          <p
            role="status"
            className={`mt-4 rounded-xl px-3 py-2 text-sm font-semibold ${notice.failed ? "bg-[var(--codiq-danger-soft)] text-[var(--codiq-danger)]" : "bg-[var(--codiq-success-soft)] text-[var(--codiq-success)]"}`}
            data-testid="services-notice"
          >
            {notice.message}
          </p>
        ) : null}
      </div>
      <div className="rounded-[26px] bg-[var(--codiq-surface)] p-6 shadow-[0_16px_44px_rgba(31,55,98,0.055)]">
        {tab === "services" ? (
          <ServicesTab notify={notify} />
        ) : tab === "overrides" ? (
          <OverridesTab notify={notify} />
        ) : tab === "flags" ? (
          <FlagsTab notify={notify} />
        ) : tab === "maintenance" ? (
          <MaintenanceTab notify={notify} />
        ) : tab === "incidents" ? (
          <IncidentsTab notify={notify} />
        ) : (
          <ConfigTab notify={notify} />
        )}
      </div>
    </section>
  );
}
