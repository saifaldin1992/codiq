/**
 * The grouped side menu the owner and the merchant share: home, then groups of which one is open
 * at a time, under the headings the menu gives them. The merchant's extra marks (a counter, a
 * capability's state) come in through `mark` and `groupMark`.
 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { NavEntry, NavGroup, NavView } from "@/config/nav-types";
import { sectionIcon, type SectionIcon } from "@/components/ui/section-icon";
import { placeOf } from "@/dashboard/menu-places";
import { t } from "@/i18n";
import { menuRowClass } from "./menu-row";

const HOME = sectionIcon("house");

type Marks = {
  /** Shown at the row's end in place of the open page's dot; null keeps the dot. */
  mark?: (entry: NavEntry) => ReactNode;
  groupMark?: (group: NavGroup) => ReactNode;
};

/** `?open=` names a group; otherwise the group holding the current page. */
function firstOpenGroup(groups: NavGroup[], holding: string): string {
  const asked = new URLSearchParams(window.location.search).get("open");
  return asked && groups.some((group) => group.id === asked) ? asked : holding;
}

/** When the menu is longer than the screen, it opens at the row of the page on screen. */
function useRowInSight(location: string) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = ref.current;
    const row = box?.querySelector("[aria-current]");
    if (!row || !box) return;
    const past = row.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom;
    if (past > 0) box.scrollTop += past + box.clientHeight / 3;
  }, [location]);
  return ref;
}

export function NavGroups(
  props: Marks & {
    label: string;
    home: NavView;
    groups: NavGroup[];
    location: string;
    onNavigate: (path: string) => void;
    /** Rows after the groups (the merchant's «شنو الجاي»). */
    children?: ReactNode;
  }
) {
  const { groups, home, location, onNavigate } = props;
  const here = placeOf(groups, location);
  const [open, setOpen] = useState(() => firstOpenGroup(groups, here?.group.id ?? ""));
  const box = useRowInSight(location);
  return (
    <nav
      ref={box}
      aria-label={props.label}
      className="codiq-scroll flex-1 overflow-y-auto px-3 py-4"
    >
      <PartName>{t(groups[0].part)}</PartName>
      <NavRow
        icon={HOME}
        label={t(home.word)}
        active={location === home.path}
        onClick={() => onNavigate(home.path)}
        className="mb-1"
      />
      <Accordion
        type="single"
        collapsible
        value={open}
        onValueChange={setOpen}
        className="space-y-1"
      >
        {groups.map((group, at) => (
          <Fragment key={group.id}>
            {at > 0 && groups[at - 1].part !== group.part ? (
              <PartName>{t(group.part)}</PartName>
            ) : null}
            {group.path ? (
              <NavRow
                icon={group.icon}
                label={t(group.word)}
                active={false}
                onClick={() => onNavigate(group.path!)}
                className=""
              />
            ) : (
              <NavGroupItem
                group={group}
                onNavigate={onNavigate}
                open={here?.group === group ? here.entry : null}
                mark={props.mark}
                groupMark={props.groupMark}
              />
            )}
          </Fragment>
        ))}
      </Accordion>
      {props.children}
    </nav>
  );
}

function PartName({ children }: { children: ReactNode }) {
  return (
    <p className="px-3.5 pb-1.5 pt-4 text-[11px] first:pt-0 font-bold text-codiq-text-muted">
      {children}
    </p>
  );
}

/** A top-level row that is a page itself: home, the till, «شنو الجاي». */
export function NavRow(props: {
  icon: SectionIcon;
  label: string;
  active: boolean;
  onClick: () => void;
  className: string;
}) {
  const Icon = props.icon;
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={`flex w-full items-center gap-3 ${menuRowClass(props.active)} ${props.className}`}
      aria-current={props.active ? "page" : undefined}
    >
      <Icon className="h-5 w-5 shrink-0" />
      <span>{props.label}</span>
    </button>
  );
}

function NavGroupItem(
  props: Marks & {
    group: NavGroup;
    onNavigate: (path: string) => void;
    /** The entry holding the page on screen, when it is one of this group's. */
    open: NavEntry | null;
  }
) {
  const { group } = props;
  const Icon = group.icon;
  const tone = props.open
    ? "bg-codiq-neutral-soft text-codiq-accent-hover"
    : "text-codiq-text-secondary hover:bg-codiq-canvas";
  return (
    <AccordionItem value={group.id} className="border-0">
      <AccordionTrigger
        className={`group rounded-2xl px-3.5 py-2.5 text-right no-underline hover:no-underline ${tone}`}
      >
        <span className="flex items-center gap-3 text-sm font-semibold">
          <Icon className="h-5 w-5 shrink-0" />
          {t(group.word)}
          {props.groupMark?.(group)}
        </span>
      </AccordionTrigger>
      <AccordionContent className="pb-1 pt-1">
        <div className="mr-5 space-y-0.5 border-r border-codiq-border py-1 pr-3">
          {group.entries.map((entry) => (
            <NavLeaf
              key={entry.path}
              entry={entry}
              active={entry === props.open}
              onNavigate={props.onNavigate}
              mark={props.mark?.(entry)}
            />
          ))}
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}

const LEAF = [
  "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-right text-[13px]",
  "transition-colors",
].join(" ");

function NavLeaf(props: {
  entry: NavEntry;
  active: boolean;
  onNavigate: (path: string) => void;
  mark?: ReactNode;
}) {
  const { entry, active } = props;
  const tone = active
    ? "bg-codiq-surface font-bold text-codiq-accent shadow-sm dark:bg-codiq-accent-soft"
    : "font-medium text-codiq-text-muted hover:bg-codiq-surface hover:text-codiq-text";
  const dot = active ? <span className="h-1.5 w-1.5 rounded-full bg-codiq-accent" /> : null;
  return (
    <button
      type="button"
      onClick={() => props.onNavigate(entry.path)}
      className={`${LEAF} ${tone}`}
      aria-current={active ? "page" : undefined}
    >
      <span>{t(entry.word)}</span>
      {props.mark ?? dot}
    </button>
  );
}
