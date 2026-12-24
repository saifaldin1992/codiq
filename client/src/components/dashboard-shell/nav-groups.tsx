/**
 * The grouped side menu the owner and the merchant share: home, then groups of which one is open
 * at a time. The merchant's extra marks (a counter, a capability's state) come in through `mark`
 * and `groupMark`.
 */
import { useState, type ReactNode } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { comingSoonLabel, type NavEntry, type NavGroup } from "@/config/navigation";
import { sectionIcon, type SectionIcon } from "@/components/ui/section-icon";
import { menuRowClass } from "./menu-row";
import { Badge } from "@/components/ui/badge";

const HOME = sectionIcon("house");

type Marks = {
  /** Shown at the row's end in place of the usual badge or dot; null keeps those. */
  mark?: (entry: NavEntry) => ReactNode;
  groupMark?: (group: NavGroup) => ReactNode;
};

/** `home` is a prefix of every page, so it is active only when it is the page itself. */
function matches(location: string, path: string, home: string) {
  return location === path || (path !== home && location.startsWith(`${path}/`));
}

/**
 * The one group holding the current page: the entry whose path says the most about it. «نقد
 * التوصيل» lives under `/orders/` and is the finance group's, not the orders'.
 */
function groupOfPage(groups: NavGroup[], location: string, home: string): string {
  let best = { id: "", length: 0 };
  for (const { id, entries } of groups)
    for (const { path } of entries)
      if (path.length > best.length && matches(location, path, home))
        best = { id, length: path.length };
  return best.id;
}

/** `?open=` names a group; otherwise the group holding the current page. */
function firstOpenGroup(groups: NavGroup[], holding: string): string {
  const asked = new URLSearchParams(window.location.search).get("open");
  return asked && groups.some((group) => group.id === asked) ? asked : holding;
}

export function NavGroups(
  props: Marks & {
    label: string;
    home: NavEntry;
    groups: NavGroup[];
    location: string;
    onNavigate: (path: string) => void;
    /** Rows after the groups (the merchant's roadmap). */
    children?: ReactNode;
  }
) {
  const { groups, home, location, onNavigate } = props;
  const holding = groupOfPage(groups, location, home.path);
  const [open, setOpen] = useState(() => firstOpenGroup(groups, holding));
  return (
    <nav aria-label={props.label} className="codiq-scroll flex-1 overflow-y-auto px-3 py-4">
      <NavRow
        icon={HOME}
        label={home.label}
        active={location === home.path}
        onClick={() => onNavigate(home.path)}
        className="mb-2"
      />
      <Accordion
        type="single"
        collapsible
        value={open}
        onValueChange={setOpen}
        className="space-y-2"
      >
        {groups.map((group) => (
          <NavGroupItem
            key={group.id}
            group={group}
            location={location}
            onNavigate={onNavigate}
            holdsPage={group.id === holding}
            mark={props.mark}
            groupMark={props.groupMark}
          />
        ))}
      </Accordion>
      {props.children}
    </nav>
  );
}

/** A top-level row that is a page itself: home, the roadmap. */
export function NavRow(props: {
  icon: SectionIcon;
  label: string;
  active: boolean;
  onClick: () => void;
  className: string;
  children?: ReactNode;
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
      {props.children}
    </button>
  );
}

function NavGroupItem(
  props: Marks & {
    group: NavGroup;
    location: string;
    onNavigate: (path: string) => void;
    holdsPage: boolean;
  }
) {
  const { group } = props;
  const Icon = group.icon;
  const tone = props.holdsPage
    ? "bg-codiq-neutral-soft text-codiq-accent-hover"
    : "text-codiq-text-secondary hover:bg-codiq-canvas";
  return (
    <AccordionItem value={group.id} className="border-0">
      <AccordionTrigger
        className={`group rounded-2xl px-3.5 py-3 text-right no-underline hover:no-underline ${tone}`}
      >
        <span className="flex items-center gap-3 text-sm font-semibold">
          <Icon className="h-5 w-5 shrink-0" />
          {group.label}
          {props.groupMark?.(group)}
        </span>
      </AccordionTrigger>
      <AccordionContent className="pb-1 pt-1">
        <div className="mr-5 space-y-0.5 border-r border-codiq-border py-1 pr-3">
          {group.entries.map((entry) => (
            <NavLeaf
              key={entry.path}
              entry={entry}
              active={props.location === entry.path}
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
    ? "bg-codiq-surface font-bold text-codiq-accent shadow-sm"
    : "font-medium text-codiq-text-muted hover:bg-codiq-surface hover:text-codiq-text";
  return (
    <button
      type="button"
      onClick={() => props.onNavigate(entry.path)}
      className={`${LEAF} ${tone}`}
      aria-current={active ? "page" : undefined}
    >
      <span>{entry.label}</span>
      {props.mark ?? <LeafEnd soon={comingSoonLabel(entry.status)} active={active} />}
    </button>
  );
}

function LeafEnd({ soon, active }: { soon: string | null; active: boolean }) {
  if (soon) return <SoonBadge>{soon}</SoonBadge>;
  return active ? <span className="h-1.5 w-1.5 rounded-full bg-codiq-accent" /> : null;
}

function SoonBadge({ children }: { children: ReactNode }) {
  return (
    <Badge tone="neutral" size="sm">
      {children}
    </Badge>
  );
}
