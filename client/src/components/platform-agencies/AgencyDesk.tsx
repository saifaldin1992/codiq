/** ق-538 — «وكالات العلامات», the owner's page: the papers waiting, and the badges. */
import { useState } from "react";
import { Stamp } from "lucide-react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { usePagedRows } from "@/hooks/usePagedRows";
import { arAgencyDesk as words } from "@/i18n/ar-agency-desk";
import { agenciesUrl, type Agency, type AgencyFilter } from "@/lib/brand-agencies";
import { AgencyCard } from "./AgencyCard";

const FILTERS: AgencyFilter[] = ["pending", "approved"];

function List({ filter }: { filter: AgencyFilter }) {
  const waits = filter === "pending";
  const { rows, cursor, failure, busy, reload, more } = usePagedRows<Agency>(
    agenciesUrl(filter),
    "agencies"
  );
  if (!rows)
    return failure ? <NotRead why={failure} onRetry={() => void reload()} /> : <LoadingLine />;
  if (!rows.length)
    return (
      <p className="text-sm text-codiq-text-muted">
        {waits ? words.emptyPending : words.emptyApproved}
      </p>
    );
  return (
    <>
      <ul className="divide-y divide-codiq-border">
        {rows.map((agency) => (
          <AgencyCard
            key={agency.id}
            agency={agency}
            waits={waits}
            onAnswered={() => void reload()}
          />
        ))}
      </ul>
      <LoadMoreButton cursor={cursor} busy={busy} onLoad={more} />
    </>
  );
}

export function AgencyDesk() {
  const [filter, setFilter] = useState<AgencyFilter>("pending");
  return (
    <Card as="section" look="lg line" data-testid="platform-agencies" className="space-y-4">
      <div className="flex items-start gap-3">
        <IconTile icon={Stamp} />
        <div>
          <h2 className="font-black text-codiq-text">{words.title}</h2>
          <p className="mt-1 text-xs leading-5 text-codiq-text-muted">{words.intro}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2" role="tablist">
        {FILTERS.map((code) => (
          <Button
            key={code}
            role="tab"
            size="sm"
            aria-selected={filter === code}
            data-testid={`agency-filter-${code}`}
            variant={filter === code ? "default" : "outline"}
            onClick={() => setFilter(code)}
          >
            {words[code]}
          </Button>
        ))}
      </div>
      <List key={filter} filter={filter} />
    </Card>
  );
}
