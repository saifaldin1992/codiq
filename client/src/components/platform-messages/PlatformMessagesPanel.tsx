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
    <div
      className="max-w-[900px] space-y-4 rounded-[24px] border border-[var(--codiq-border)] bg-[var(--codiq-surface)] p-5 shadow-sm"
      data-testid="platform-messages"
    >
      <div className="flex flex-wrap gap-2">
        {tabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={tab === entry.id}
            onClick={() => setTab(entry.id)}
            data-testid={`platform-messages-tab-${entry.id}`}
            className={`rounded-full px-3 py-1.5 text-sm font-bold ${tab === entry.id ? "bg-[var(--codiq-accent)] text-[var(--codiq-surface)]" : "bg-[var(--codiq-surface-sunken)] text-[var(--codiq-text-secondary)]"}`}
          >
            {entry.label}
          </button>
        ))}
      </div>
      {tab === "desk" ? <PlatformDesk /> : null}
      {tab === "broadcasts" ? <PlatformBroadcasts /> : null}
      {tab === "reports" ? <ReportsQueue /> : null}
      {tab === "escalations" ? <EscalationsQueue /> : null}
      {tab === "assistant" ? <AssistantTrial /> : null}
    </div>
  );
}
