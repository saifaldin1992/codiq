/** ق-529 — the light at the head of the owner's home, and the way to what it is about. */
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { usePlatformLight } from "@/lib/platform-light";
import { LightCard } from "./light";
import { LightPlace } from "./light-place";

export function HomeLight({ navigate }: { navigate: (path: string) => void }) {
  const light = usePlatformLight();
  if (!light) return <LightPlace />;
  const calm = light.colour === "green";
  return (
    <LightCard light={light}>
      <Button
        variant={calm ? "outline" : "default"}
        onClick={() => navigate("/platform/dashboard/status")}
        data-testid="light-open"
      >
        {t(calm ? "light.openStatus" : "light.openFault")}
      </Button>
    </LightCard>
  );
}
