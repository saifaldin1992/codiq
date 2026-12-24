/** «بحث شامل» on the top bar: it opens the search over products, orders and customers. */
import { Search } from "lucide-react";
import { ON_BAR } from "@/components/dashboard-shell/on-bar";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

const KEYS =
  "hidden rounded-md bg-codiq-neutral-soft px-1.5 py-0.5 text-[10px] " +
  "font-bold text-codiq-text-muted lg:inline";

export function SearchButton({ onOpen }: { onOpen: () => void }) {
  return (
    <Button
      variant="outline"
      size="xs"
      type="button"
      data-testid="global-search-open"
      aria-label={t("shell.search")}
      onClick={onOpen}
      className={ON_BAR}
    >
      <Search className="h-4 w-4 lg:text-codiq-accent" />
      <span className="max-lg:hidden">{t("shell.search")}</span>
      <kbd className={KEYS} dir="ltr">
        Ctrl K
      </kbd>
    </Button>
  );
}
