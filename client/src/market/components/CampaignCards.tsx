/** The running campaigns, on the market's front page. */
import { t } from "@/i18n";
import { useEffect, useState } from "react";
import { Megaphone, Zap } from "lucide-react";
import { Link } from "wouter";
import { marketGet } from "../market-api";
import { type LiveCampaign, WheelCard } from "../pages/MarketCampaignPage";
import { Countdown } from "./Countdown";

/** The front page's card for a running (or about to start) campaign. */
export function CampaignCards() {
  const [campaigns, setCampaigns] = useState<LiveCampaign[]>([]);
  useEffect(() => {
    void marketGet<{ campaigns: LiveCampaign[] }>("/api/market/campaigns/live")
      .then((body) => setCampaigns(body.campaigns))
      .catch(() => undefined);
  }, []);
  if (!campaigns.length) return <WheelCard />;
  return (
    <div className="space-y-3">
      <WheelCard />
      {campaigns.map((campaign) => (
        <Link
          key={campaign.slug}
          href={`/campaign/${encodeURIComponent(campaign.slug)}`}
          className="block space-y-1 rounded-[24px] bg-codiq-accent p-4 text-codiq-surface shadow-sm"
          data-testid={`market-home-campaign-${campaign.slug}`}
        >
          <p className="inline-flex items-center gap-1 text-[11px] font-bold opacity-90">
            <Megaphone className="h-3.5 w-3.5" /> {t("market.campaign")}
          </p>
          <p className="text-lg font-black">{campaign.title}</p>
          {campaign.nextHour ? (
            <p className="inline-flex items-center gap-1 text-xs font-bold">
              <Zap className="h-3.5 w-3.5" />{" "}
              {campaign.nextHour.running ? (
                <>
                  {t("market.hour.ends")} <Countdown until={campaign.nextHour.endsAt} />
                </>
              ) : (
                <>
                  {t("market.hour.starts")} <Countdown until={campaign.nextHour.startsAt} />
                </>
              )}
            </p>
          ) : campaign.subtitle ? (
            <p className="text-xs opacity-90">{campaign.subtitle}</p>
          ) : null}
        </Link>
      ))}
    </div>
  );
}
