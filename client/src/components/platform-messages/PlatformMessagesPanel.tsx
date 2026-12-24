/**
 * «رسائل التجّار» — the platform's messaging (ر-ب): the desk with the stores and the notices
 * (`merchants.message`), and the moderators' reports and escalations (`messages.moderate`).
 * A staff member sees the tabs his permissions open. The owner's menu gives each its own page
 * (ق-407), so his screens are the same parts without the tabs.
 */
import { useState, type ReactNode } from "react";
import { AssistantTrial } from "./AssistantTrial";
import { PlatformBroadcasts } from "./PlatformBroadcasts";
import { PlatformDesk } from "./PlatformDesk";
import { EscalationsQueue, ReportsQueue } from "./PlatformModeration";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";

type Tab = "desk" | "broadcasts" | "reports" | "escalations" | "assistant";
const TABS: { id: Tab; label: string; moderation: boolean }[] = [
  { id: "desk", label: "المتاجر", moderation: false },
  { id: "broadcasts", label: "الإعلانات", moderation: false },
  { id: "reports", label: "البلاغات", moderation: true },
  { id: "escalations", label: "المرفوعة إلى الدعم", moderation: true },
  { id: "assistant", label: "المساعد الذكيّ", moderation: true },
];

const PARTS: Record<Tab, () => ReactNode> = {
  desk: PlatformDesk,
  broadcasts: PlatformBroadcasts,
  reports: ReportsQueue,
  escalations: EscalationsQueue,
  assistant: AssistantTrial,
};

const page = (tab: Tab) => {
  const Part = PARTS[tab];
  return function MessagesPage() {
    return (
      <Card className="max-w-[900px] space-y-4" data-testid={`platform-messages-${tab}`}>
        <Part />
      </Card>
    );
  };
};
export const OwnerDesk = page("desk");
export const OwnerBroadcasts = page("broadcasts");
export const OwnerReports = page("reports");
export const OwnerEscalations = page("escalations");
export const OwnerAssistant = page("assistant");

export function PlatformMessagesPanel({
  canMessage = true,
  canModerate = true,
  start,
}: {
  canMessage?: boolean;
  canModerate?: boolean;
  start?: Tab;
}) {
  const tabs = TABS.filter((tab) => (tab.moderation ? canModerate : canMessage));
  const [tab, setTab] = useState<Tab>(start ?? tabs[0]?.id ?? "desk");
  const Part = PARTS[tab];
  return (
    <Card className="max-w-[900px] space-y-4" data-testid="platform-messages">
      <div className="flex flex-wrap gap-2">
        {tabs.map((entry) => (
          <Chip
            on={tab === entry.id}
            key={entry.id}
            onClick={() => setTab(entry.id)}
            data-testid={`platform-messages-tab-${entry.id}`}
          >
            {entry.label}
          </Chip>
        ))}
      </div>
      <Part />
    </Card>
  );
}
