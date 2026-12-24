/**
 * The frame every dashboard stands in (owner, merchant, store staff, platform staff): the side
 * menu, the same menu as a phone drawer, the top bar and the page column. It was four copies,
 * the merchant's twice (ق-376). A shell gives the menu, the top bar's actions and the page.
 */
import { useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { MobileDrawer } from "@/components/MobileDrawer";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { ON_BAR } from "./on-bar";

const ASIDE = [
  "sticky top-0 z-30 hidden h-screen shrink-0 border-l border-codiq-border-strong",
  "bg-codiq-surface shadow-[-16px_0_38px_color-mix(in_srgb,var(--codiq-shade)_5.5%,transparent)] lg:block",
].join(" ");

/** On a phone the top bar is the brand's own, with its logo; on a wide screen it is the page's. */
const HEAD = [
  "flex items-center justify-between gap-1.5 px-3 py-3 sm:gap-2 sm:px-8 lg:px-10 lg:pb-4 lg:pt-5",
  "max-lg:mb-4 max-lg:bg-codiq-phone-head max-lg:text-codiq-on-fill",
].join(" ");

export function DashboardFrame(props: {
  /** The menu's width class, e.g. "w-[300px]": the side menu and the drawer share it. */
  widthClass: string;
  /** Drawn twice, beside the page and in the drawer; `close` shuts the drawer after a choice. */
  menu: (close: () => void) => ReactNode;
  actions: ReactNode;
  /** The bar at the foot of a phone, where the dashboard has one: the page ends above it. */
  foot?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <div className="min-h-screen bg-codiq-canvas text-codiq-text lg:flex">
      <aside className={`${ASIDE} ${props.widthClass}`}>{props.menu(() => undefined)}</aside>
      <MobileDrawer open={open} onClose={close} widthClass={props.widthClass}>
        {props.menu(close)}
      </MobileDrawer>
      <main className={`min-h-screen min-w-0 flex-1 ${props.foot ? "max-lg:pb-24" : ""}`}>
        <header className={HEAD}>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setOpen(true)}
            className={`lg:hidden ${ON_BAR}`}
            aria-label={t("menu.open")}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <BrandLogo onDark className="h-7 max-[339px]:hidden sm:h-8 lg:hidden" />
          <div className="mr-auto flex items-center gap-1.5 sm:gap-2">{props.actions}</div>
        </header>
        {props.children}
      </main>
      {props.foot}
    </div>
  );
}

/** What stands alone on the screen before the shell may draw: the session check, or its refusal. */
export function DashboardGate({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-codiq-canvas p-5">{children}</main>
  );
}

/** The menu's head: the logo, and whose menu it is. */
export function MenuHead(props: { caption: string; children?: ReactNode }) {
  return (
    <div className="border-b border-codiq-border px-5 pb-4 pt-5">
      <BrandLogo className="h-10" />
      <p className="mt-2.5 text-xs font-medium text-codiq-text-muted">{props.caption}</p>
      {props.children}
    </div>
  );
}
