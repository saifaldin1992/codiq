/**
 * Ideas study ل-4, ق-486 — the screens of one place read as one page with tabs: the row lists the
 * place's views (dashboard/menu-places.ts takes them from the menu), the current one marked. Each
 * keeps its own address, so links and bookmarks still open the same screen.
 */
import { useEffect, useRef } from "react";
import type { NavView } from "@/config/nav-types";
import { t } from "@/i18n";

const ROW = "codiq-scroll -mx-1 mb-5 overflow-x-auto";
const TAB = "whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition-colors";
const HERE = "bg-codiq-surface text-codiq-accent shadow-sm dark:bg-codiq-accent-soft";
const ELSEWHERE = "text-codiq-text-muted hover:text-codiq-text";

export function ViewTabs(props: {
  tabs: NavView[];
  location: string;
  /** The address a tab opens: the merchant's carries the store. */
  hrefOf: (path: string) => string;
  navigate: (href: string) => void;
}) {
  const row = useRef<HTMLElement>(null);
  // A long row on a phone opens at the current tab, not at its first.
  useEffect(() => {
    const current = row.current?.querySelector("[aria-current]");
    current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [props.location]);
  if (!props.tabs.length) return null;
  return (
    <nav ref={row} aria-label={t("shell.viewTabs")} className={ROW}>
      <div className="flex w-max gap-1 rounded-2xl bg-codiq-neutral-soft p-1">
        {props.tabs.map((view) => {
          const href = props.hrefOf(view.path);
          const here = view.path === props.location;
          return (
            <a
              key={view.path}
              href={href}
              aria-current={here ? "page" : undefined}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                event.preventDefault();
                props.navigate(href);
              }}
              className={`${TAB} ${here ? HERE : ELSEWHERE}`}
            >
              {t(view.word)}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
