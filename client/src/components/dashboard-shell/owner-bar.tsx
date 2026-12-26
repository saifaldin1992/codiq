/** ق-407 — the owner's bar at the foot of the phone; ق-529: the platform's light on «المراقبة». */
import { ownerHome, ownerMenu } from "@/config/owner-nav";
import { t } from "@/i18n";
import { sectionIcon } from "@/components/ui/section-icon";
import { usePlatformLight, type LightColour } from "@/lib/platform-light";
import { PhoneBar } from "./phone-bar";

const HOME = sectionIcon("house");
export const iconOf = (id: string) =>
  ownerMenu.groups.find((group) => group.id === id)?.icon ?? HOME;

const PLACES = [
  { word: "ownerMenu.home", icon: HOME, path: ownerHome, group: "home" },
  {
    word: "ownerMenu.barMerchants",
    icon: iconOf("merchants"),
    path: "/platform/dashboard/merchants",
    group: "merchants",
  },
  {
    word: "ownerMenu.messages",
    icon: iconOf("messages"),
    path: "/platform/dashboard/messages",
    group: "messages",
  },
  {
    word: "ownerMenu.barMonitoring",
    icon: iconOf("monitoring"),
    path: "/platform/dashboard/status",
    group: "monitoring",
  },
] as const;

const DOT: Record<LightColour, string> = {
  green: "bg-codiq-success",
  yellow: "bg-codiq-warning",
  red: "bg-codiq-danger",
};

export function OwnerBar(props: { here: string; go: (path: string) => void; onMore: () => void }) {
  const light = usePlatformLight();
  const dot = light && { look: DOT[light.colour], says: t(`ownerMenu.light.${light.colour}`) };
  const places = PLACES.map((place) =>
    place.group === "monitoring" && dot ? { ...place, dot } : place
  );
  return <PhoneBar places={places} {...props} />;
}
