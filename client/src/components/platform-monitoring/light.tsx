/** ق-529 — the light: a mark and a colour, never the colour alone, and what it is about. */
import "@/i18n/for-platform-monitoring"; // first: its words
import type { ReactNode } from "react";
import { Check, Clock3 } from "lucide-react";
import { hasWords, t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import type { LightColour, PlatformLight } from "@/lib/platform-light";
import { faultWord } from "./fault-word";
import { cn } from "@/lib/utils";
import { ago, counted } from "@/lib/when-words";

const LAMP: Record<LightColour, string> = {
  green: "bg-codiq-success text-codiq-on-fill",
  yellow: "bg-codiq-warning-soft text-codiq-warning ring-2 ring-codiq-warning ring-inset",
  red: "bg-codiq-danger text-codiq-on-fill",
};
const GROUND: Record<LightColour, string> = {
  green: "bg-codiq-success-soft",
  yellow: "bg-codiq-warning-soft",
  red: "bg-codiq-danger-soft",
};
const INK: Record<LightColour, string> = {
  green: "text-codiq-success",
  yellow: "text-codiq-warning",
  red: "text-codiq-danger-on-soft",
};

export function Lamp({ colour, big }: { colour: LightColour; big?: boolean }) {
  const Icon = colour === "yellow" ? Clock3 : Check;
  const size = big ? "h-14 w-14 text-3xl" : "h-9 w-9 text-lg";
  return (
    <span
      aria-hidden="true"
      className={cn("grid shrink-0 place-items-center rounded-full", size, LAMP[colour])}
    >
      {colour === "red" ? (
        <b className="leading-none">!</b>
      ) : (
        <Icon className={big ? "h-7 w-7" : "h-5 w-5"} strokeWidth={2.6} />
      )}
    </span>
  );
}

function wordsOf({ about, late, checkedAt }: PlatformLight): [string, string] {
  if (about) {
    const word = faultWord(about);
    const hit = about.storeCount
      ? t("light.stores", { stores: counted("monitor.stores", about.storeCount) })
      : null;
    const who = `${word}.who` as MessageKey;
    return [t(word), hit ?? (hasWords(who) ? t(who) : t("light.goesOn"))];
  }
  if (late) return [t(`light.late.${late}`), t(`light.late.${late}.who`)];
  const checked = checkedAt ? t("light.checked", { when: ago(checkedAt) }) : t("light.checkedNow");
  return [t("light.green"), checked];
}

export function LightCard({ light, children }: { light: PlatformLight; children?: ReactNode }) {
  const [title, detail] = wordsOf(light);
  return (
    <section
      role="status"
      data-testid="platform-light"
      data-colour={light.colour}
      className={cn("flex flex-wrap items-center gap-4 rounded-[24px] p-5", GROUND[light.colour])}
    >
      <Lamp colour={light.colour} big />
      <div className={cn("min-w-0 flex-1 basis-44", INK[light.colour])}>
        <h2 className="font-display text-xl font-bold">{title}</h2>
        <p className="mt-1 text-sm leading-6">{detail}</p>
      </div>
      {children}
    </section>
  );
}
