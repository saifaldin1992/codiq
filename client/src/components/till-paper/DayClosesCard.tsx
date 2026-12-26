/** ق-523 — what the merchant sees of each till's day: open, even, short or over. */
import "@/i18n/for-till-day"; // first: its words
import { CalendarCheck } from "lucide-react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { useReviewQueue } from "@/components/pos-review-queue";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import { SectionLabel } from "@/components/ui/section-label";
import { t } from "@/i18n";
import { dayTime, num } from "@/lib/locale";
import { type DayClose, DaySheet, DifferenceBadge } from "./DaySheet";

type Closed = DayClose & { device: string; by: string };
type Open = { id: string; device: string; since: string; salesCount: number };

const LINE = "flex items-center justify-between gap-3 py-3 text-sm";

export function DayClosesCard({ storeSlug }: { storeSlug: string }) {
  const list = useReviewQueue<Closed>(storeSlug, "day-closes", "closes", true);
  const { rows, failure, forbidden, more } = list;
  const open = (list.first?.open ?? []) as Open[];
  if (forbidden) return null;
  return (
    <Card look="xl" data-testid="day-closes">
      <SectionLabel icon={CalendarCheck} className="mb-2">
        {t("day.listTitle")}
      </SectionLabel>
      <p className="mb-4 text-sm leading-7 text-codiq-text-muted">{t("day.listHint")}</p>
      <Notice tone="danger">{failure}</Notice>
      {rows === null && !failure && <LoadingLine />}
      {rows?.length === 0 && !open.length && (
        <p className="text-sm text-codiq-text-muted">{t("day.none")}</p>
      )}
      <ul className="divide-y divide-codiq-border">
        {open.map((day) => (
          <li key={day.id} className={LINE} data-testid="day-open">
            <Named title={day.device}>
              {t("day.openSince", { time: dayTime(day.since), count: num(day.salesCount) })}
            </Named>
            <Badge>{t("day.openTag")}</Badge>
          </li>
        ))}
        {rows?.map((day) => (
          <li key={day.id}>
            <details data-testid="day-closed">
              <summary className={`${LINE} cursor-pointer`}>
                <Named title={dayTime(day.closedAt)}>
                  {[day.by, day.device].filter(Boolean).join(t("paper.and"))}
                </Named>
                <DifferenceBadge day={day} />
              </summary>
              <div className="pb-4">
                {day.reason && (
                  <p className="mb-3 text-sm">{t("day.whySaid", { reason: day.reason })}</p>
                )}
                <DaySheet day={day} goods />
              </div>
            </details>
          </li>
        ))}
      </ul>
      <LoadMoreButton {...more} testId="day-closes-more" />
    </Card>
  );
}

function Named({ title, children }: { title: string; children: string }) {
  return (
    <span>
      <span className="block font-bold">{title}</span>
      <span className="text-xs text-codiq-text-muted">{children}</span>
    </span>
  );
}
