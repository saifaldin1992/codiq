/**
 * Ideas study ل-8, ق-486 — «كلّ الأقسام»: every screen of the dashboard on one sheet, grouped as
 * the menu groups them, so any screen is two taps from any page. The phone's bar opens it with
 * «المزيد», and the merchant's top bar on a wide screen. Only built screens are here.
 */
import { t } from "@/i18n";
import type { NavGroup } from "@/config/nav-types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const LINE = [
  "w-full rounded-lg px-2 py-2 text-right text-[13px] font-semibold text-codiq-text-secondary",
  "hover:bg-codiq-canvas hover:text-codiq-accent",
].join(" ");

/** What a group offers: its entries, each followed by its other views. */
const screensOf = (group: NavGroup) =>
  group.path
    ? [{ word: group.word, path: group.path }]
    : group.entries.flatMap((entry) => [entry, ...(entry.views ?? [])]);

export function AllSections(props: {
  groups: NavGroup[];
  onClose: () => void;
  go: (path: string) => void;
}) {
  const pick = (path: string) => {
    props.onClose();
    props.go(path);
  };
  return (
    <Dialog open onOpenChange={props.onClose}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t("shell.sections.title")}</DialogTitle>
          <DialogDescription>{t("shell.sections.hint")}</DialogDescription>
        </DialogHeader>
        <div data-testid="all-sections" className="grid grid-cols-2 gap-x-3 gap-y-5 lg:grid-cols-3">
          {props.groups.map((group) => {
            const Icon = group.icon;
            return (
              <section key={group.id}>
                <h3 className="flex items-center gap-2 text-sm font-bold text-codiq-text [word-spacing:2px]">
                  <Icon className="h-5 w-5 shrink-0 text-codiq-accent" />
                  {t(group.word)}
                </h3>
                <ul className="mt-1">
                  {screensOf(group).map((view) => (
                    <li key={view.path}>
                      <button
                        type="button"
                        data-testid="all-sections-entry"
                        className={LINE}
                        onClick={() => pick(view.path)}
                      >
                        {t(view.word)}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
