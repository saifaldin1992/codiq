/**
 * Ideas study س-2 — «ما يقوله المشترون»: the quick tags under the stars, as a
 * share of the store's ratings. The server stays silent below three ratings,
 * and so does this card.
 */
import { useEffect, useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { marketGet } from "../market-api";
import { t } from "@/i18n";

type Share = { code: string; label: string; percent: number };
type Summary = { ratings: number; praise: Share[]; complaints: Share[] };

function Bars({ rows, tone }: { rows: Share[]; tone: "praise" | "complaint" }) {
  const bar = tone === "praise" ? "bg-codiq-success" : "bg-codiq-danger";
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.code} className="text-xs font-semibold text-codiq-text-secondary">
          <div className="flex justify-between">
            <span>{row.label}</span>
            <span dir="ltr" className="tabular-nums">
              {row.percent}%
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-codiq-neutral-soft">
            <div className={`h-1.5 rounded-full ${bar}`} style={{ width: `${row.percent}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RatingSummary({ slug }: { slug: string }) {
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    marketGet<Summary>(`/api/market/stores/${encodeURIComponent(slug)}/rating-summary`)
      .then(setSummary)
      .catch(() => setSummary(null));
  }, [slug]);

  if (!summary || (!summary.praise.length && !summary.complaints.length)) return null;
  return (
    <section
      data-testid="market-rating-summary"
      className="space-y-4 rounded-[26px] bg-codiq-surface p-4 shadow-sm"
    >
      <h2 className="text-sm font-black text-codiq-text">
        {t("ratingSummary.title", { count: summary.ratings })}
      </h2>
      {summary.praise.length ? (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-bold text-codiq-success">
            <ThumbsUp className="h-3.5 w-3.5" /> {t("ratingSummary.praise")}
          </p>
          <Bars rows={summary.praise} tone="praise" />
        </div>
      ) : null}
      {summary.complaints.length ? (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-bold text-codiq-danger">
            <ThumbsDown className="h-3.5 w-3.5" /> {t("ratingSummary.complaints")}
          </p>
          <Bars rows={summary.complaints} tone="complaint" />
        </div>
      ) : null}
    </section>
  );
}
