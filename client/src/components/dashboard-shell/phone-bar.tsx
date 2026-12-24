/**
 * ق-407 — the bar at the foot of a dashboard on a phone: the few places opened every day, and
 * «المزيد» for the rest. The merchant's holds the add button in its middle, in the identity's live
 * green. A wide screen has the side menu instead.
 */
import type { ReactNode } from "react";
import { sectionIcon, type SectionIcon } from "@/components/ui/section-icon";
import type { MessageKey } from "@/i18n/ar";
import { t } from "@/i18n";

const MORE = sectionIcon("squares-four");
const BAR = [
  "fixed inset-x-0 bottom-0 z-30 border-t border-codiq-border bg-codiq-surface",
  "pb-[env(safe-area-inset-bottom)] lg:hidden",
].join(" ");
const CELL = "flex w-full flex-col items-center gap-1 pb-1.5 pt-2 text-[11px] font-bold";

type BarPlace = { word: MessageKey; icon: SectionIcon; path: string; group: string };

export function PhoneBar(props: {
  places: readonly BarPlace[];
  /** The group of the page on screen; «home» for the home page. */
  here: string;
  go: (path: string) => void;
  onMore: () => void;
  /** Stands in the middle. */
  add?: ReactNode;
}) {
  const cells = props.places.map((place) => (
    <Cell
      key={place.path}
      icon={place.icon}
      label={t(place.word)}
      here={place.group === props.here}
      onClick={() => props.go(place.path)}
    />
  ));
  if (props.add) cells.splice(2, 0, <li key="add">{props.add}</li>);
  return (
    <nav aria-label={t("shell.phoneBar")} className={BAR} data-testid="phone-bar">
      <ul className="mx-auto grid max-w-[560px] grid-cols-5">
        {cells}
        <Cell icon={MORE} label={t("shell.more")} here={false} onClick={props.onMore} />
      </ul>
    </nav>
  );
}

function Cell(props: { icon: SectionIcon; label: string; here: boolean; onClick: () => void }) {
  const Icon = props.icon;
  const tone = props.here ? "text-codiq-accent" : "text-codiq-text-muted";
  return (
    <li>
      <button
        type="button"
        onClick={props.onClick}
        aria-current={props.here ? "page" : undefined}
        className={`${CELL} ${tone}`}
      >
        <Icon className="h-6 w-6" />
        {props.label}
      </button>
    </li>
  );
}
