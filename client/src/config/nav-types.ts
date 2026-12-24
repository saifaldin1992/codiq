/**
 * What a dashboard's menu is made of (ق-407, ق-486). A place in the menu opens a built screen;
 * `views` are the other screens of the same place, one tap away in the tab row above them. A name
 * is a key of the words table and is read when the menu is drawn, never while a module loads.
 */
import type { SectionIcon } from "@/components/ui/section-icon";
import type { MessageKey } from "@/i18n/ar";

/** ق-251: `capability` names what the screen needs; the menu shows the platform's word on it. */
export type NavView = { word: MessageKey; path: string; capability?: string };
/** `tab` is the entry's own name in its tab row, when the menu's name covers all of its views. */
export type NavEntry = NavView & { views?: NavView[]; tab?: MessageKey };

export type NavGroup = {
  id: string;
  word: MessageKey;
  icon: SectionIcon;
  /** The heading this group stands under. */
  part: MessageKey;
  entries: NavEntry[];
  /** A group that is one screen: its row opens it. */
  path?: string;
  /** The tab row above each of its screens lists the whole group, not the entry's views alone. */
  tabs?: boolean;
  /** Shown once this is so for the store: its till is paired, the market is open. */
  needs?: "till" | "market";
};

/** `aside` holds the built screens the menu does not list, for their names and their heads. */
export type NavMenu = { home: NavView; groups: NavGroup[]; aside: NavGroup };

/** What waits to be built, under the section it will open in. */
export type ComingPart = { word: MessageKey; items: MessageKey[] };
