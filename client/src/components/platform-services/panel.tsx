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
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";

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
    <section className="space-y-5" data-testid="platform-services">
      <Card look="xl">
        <h2 className="flex items-center gap-2 text-xl font-bold text-codiq-text">
          <Power className="h-5 w-5 text-codiq-accent" />
          الخدمات والإتاحة
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-codiq-text-muted">
          ما تقدّمه المنصّة، وهل هو متاح الآن ولمن — من هنا كإعدادات لا كود. الأعلى يغلب: قيدُ
          المنصّة فوق التاجر فوق المتجر فوق الحالة الافتراضيّة فوق علم الطرح.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {tabs.map((t) => (
            <Chip
              on={tab === t.id}
              key={t.id}
              onClick={() => setTab(t.id)}
              data-testid={`tab-${t.id}`}
            >
              {t.label}
            </Chip>
          ))}
        </div>
        {notice ? (
          <Notice
            tone={notice.failed ? "danger" : "success"}
            className="mt-4"
            testId="services-notice"
          >
            {notice.message}
          </Notice>
        ) : null}
      </Card>
      <Card look="xl">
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
      </Card>
    </section>
  );
}
