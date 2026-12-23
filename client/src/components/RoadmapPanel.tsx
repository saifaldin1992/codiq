import { CalendarClock } from "lucide-react";
import { comingSoonLabel, type NavEntry } from "@/config/navigation";
import { Card } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import { Badge } from "@/components/ui/badge";

/**
 * «قريباً» — everything not built yet, in one place instead of a badge on one menu entry in three
 * (ق-407): a person comes here on purpose, and the menus hold working screens only. Each address
 * still opens and says the same. When it will be built is not promised here (ق-457).
 */
export function RoadmapPanel({ entries }: { entries: readonly NavEntry[] }) {
  return (
    <div className="max-w-[760px]">
      <Card look="xl">
        <SectionLabel icon={CalendarClock} className="mb-2">خارطة الطريق</SectionLabel>
        <h2 className="mb-1 text-xl font-bold text-codiq-text">ما الذي يُبنى بعد</h2>
        <p className="mb-7 text-sm leading-7 text-codiq-text-muted">
          صفحات لم تُبنَ بعد. كلّ واحدة تفتح في مكانها حين تجهز.
        </p>
        <ul className="space-y-2">
          {entries.map((entry) => (
            <li
              key={entry.path}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-codiq-border px-4 py-3"
            >
              <span className="text-sm font-semibold text-codiq-text">{entry.label}</span>
              <Badge tone="accent">{comingSoonLabel(entry.status) ?? ""}</Badge>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
