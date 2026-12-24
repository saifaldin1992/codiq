/**
 * Ideas study ل-8 — «كلّ الأقسام»: every working screen of the dashboard on one sheet, grouped as
 * the sidebar groups them, one click from any page. The roadmap's «قريباً» entries stay where
 * they live (the roadmap page), so this sheet only ever offers somewhere that opens.
 */
import { LayoutGrid } from "lucide-react";
import { useState } from "react";
import { t } from "@/i18n";
import { ON_BAR } from "@/components/dashboard-shell/on-bar";
import { Button } from "@/components/ui/button";
import { merchantNavGroups } from "@/config/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function AllSectionsButton(props: { go: (path: string) => void }) {
  const [open, setOpen] = useState(false);
  const pick = (path: string) => {
    setOpen(false);
    props.go(path);
  };
  return (
    <>
      <Button
        variant="outline"
        size="xs"
        type="button"
        className={ON_BAR}
        data-testid="top-all-sections"
        aria-label={t("shell.sections.title")}
        onClick={() => setOpen(true)}
      >
        <LayoutGrid className="h-4 w-4" />
        <span className="hidden lg:inline">{t("shell.sections.title")}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("shell.sections.title")}</DialogTitle>
            <DialogDescription>{t("shell.sections.hint")}</DialogDescription>
          </DialogHeader>
          <div data-testid="all-sections" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {merchantNavGroups.map((group) => {
              const Icon = group.icon;
              const entries = group.entries.filter((entry) => entry.status === "implemented");
              if (!entries.length) return null;
              return (
                <section key={group.id} className="space-y-1">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-codiq-text">
                    <Icon className="h-5 w-5 text-codiq-accent" />
                    {group.label}
                  </h3>
                  <ul className="space-y-0.5">
                    {entries.map((entry) => (
                      <li key={entry.path}>
                        <button
                          type="button"
                          data-testid="all-sections-entry"
                          className="w-full rounded-lg px-2 py-1.5 text-right text-xs font-semibold text-codiq-text-secondary hover:bg-codiq-canvas hover:text-codiq-accent"
                          onClick={() => pick(entry.path)}
                        >
                          {entry.label}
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
    </>
  );
}
