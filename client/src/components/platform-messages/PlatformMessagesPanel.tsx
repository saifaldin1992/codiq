/**
 * «رسائل التجّار» — the platform's messaging (ر-ب): the desk with the stores and the notices
 * (`merchants.message`), and the moderators' reports and escalations (`messages.moderate`).
 * The owner holds both; a staff member sees the tabs his permissions open.
 */
import { useState } from "react";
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
      {tab === "desk" ? <PlatformDesk /> : null}
      {tab === "broadcasts" ? <PlatformBroadcasts /> : null}
      {tab === "reports" ? <ReportsQueue /> : null}
      {tab === "escalations" ? <EscalationsQueue /> : null}
      {tab === "assistant" ? <AssistantTrial /> : null}
    </Card>
  );
}
