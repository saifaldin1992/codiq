/**
 * Platform services and availability — panel. Split verbatim from PlatformServicesPanel.tsx
 * (review batch 7, ت-٣);
 * PlatformServicesPanel.tsx re-exports what it always exported.
 */
import { type ComponentType, type ReactNode, useCallback, useState } from "react";
import { Power } from "lucide-react";
import { MaintenanceTab, IncidentsTab } from "@/components/PlatformMaintenancePanel";
import { ConfigTab } from "@/components/PlatformConfigPanel";
import { ServicesTab } from "./services";
import { OverridesTab } from "./overrides";
import { FlagsTab } from "./flags";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import type { PlatformPermissionCode } from "@/config/platform-permission-labels";
import { usePlatformMay } from "@/lib/platform-may";

type Tab = "services" | "overrides" | "flags" | "config" | "maintenance" | "incidents";
type Notify = (message: string, failed?: boolean) => void;
const LABELS: Record<Tab, string> = {
  services: "الخدمات والميزات",
  overrides: "التجاوزات",
  flags: "الإطلاق على دفعات",
  maintenance: "الصيانة",
  incidents: "الحوادث",
  config: "الحدود",
};
const PARTS: Record<Tab, ComponentType<{ notify: Notify }>> = {
  services: ServicesTab,
  overrides: OverridesTab,
  flags: FlagsTab,
  config: ConfigTab,
  maintenance: MaintenanceTab,
  incidents: IncidentsTab,
};

function TabbedScreen(props: { tabs: readonly Tab[]; testId: string; children?: ReactNode }) {
  const [tab, setTab] = useState(props.tabs[0]);
  const [notice, setNotice] = useState<{ message: string; failed: boolean } | null>(null);
  const notify = useCallback<Notify>(
    (message, failed = false) => setNotice({ message, failed }),
    []
  );
  const Part = PARTS[tab];
  return (
    <section className="space-y-5" data-testid={props.testId}>
      <Card look="xl" className="space-y-4">
        {props.children}
        <div className="flex flex-wrap gap-2">
          {props.tabs.map((id) => (
            <Chip on={tab === id} key={id} onClick={() => setTab(id)} data-testid={`tab-${id}`}>
              {LABELS[id]}
            </Chip>
          ))}
        </div>
        {notice ? (
          <Notice tone={notice.failed ? "danger" : "success"} testId="services-notice">
            {notice.message}
          </Notice>
        ) : null}
      </Card>
      <Card look="xl">
        <Part notify={notify} />
      </Card>
    </section>
  );
}

const AVAILABILITY = ["services", "overrides", "flags", "config"] as const;
const UPKEEP = ["maintenance", "incidents"] as const;

function AvailabilityIntro() {
  return (
    <div>
      <h2 className="flex items-center gap-2 text-xl font-bold text-codiq-text">
        <Power className="h-5 w-5 text-codiq-accent" />
        الخدمات والإتاحة
      </h2>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-codiq-text-muted">
        ما تقدّمه المنصّة، وهل هو متاح الآن ولمن. الأعلى يغلب: قرار المنصّة، ثمّ التاجر، ثمّ المتجر،
        ثمّ الحالة المعتادة، ثمّ الإطلاق على دفعات.
      </p>
    </div>
  );
}

/** Who may open each part: the job its reading and its acts ask for on the server. */
const JOB: Record<Tab, PlatformPermissionCode> = {
  services: "services.manage",
  overrides: "availability.manage",
  flags: "services.manage",
  config: "services.manage",
  maintenance: "availability.manage",
  incidents: "availability.manage",
};

/** The platform team's one screen: its menu has a single entry for both jobs. */
export function PlatformServicesPanel() {
  const may = usePlatformMay();
  const tabs = [...AVAILABILITY, ...UPKEEP].filter((tab) => may(JOB[tab]));
  return (
    <TabbedScreen tabs={tabs} testId="platform-services">
      <AvailabilityIntro />
    </TabbedScreen>
  );
}

/** ق-407: the owner's menu gives each job its own page. */
export function OwnerAvailability() {
  return (
    <TabbedScreen tabs={AVAILABILITY} testId="platform-services">
      <AvailabilityIntro />
    </TabbedScreen>
  );
}

export function OwnerMaintenance() {
  return <TabbedScreen tabs={UPKEEP} testId="platform-maintenance" />;
}
