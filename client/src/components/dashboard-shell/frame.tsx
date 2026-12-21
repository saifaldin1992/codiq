/**
 * The frame every dashboard stands in (owner, merchant, store staff, platform staff): the side
 * menu, the same menu as a phone drawer, the top bar and the page column. It was four copies,
 * the merchant's twice (ق-376). A shell gives the menu, the top bar's actions and the page.
 */
import { useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { MobileDrawer } from "@/components/MobileDrawer";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

const ASIDE = [
  "sticky top-0 z-30 hidden h-screen shrink-0 border-l border-codiq-border-strong",
  "bg-codiq-surface shadow-[-16px_0_38px_rgba(36,52,82,0.055)] lg:block",
].join(" ");

export function DashboardFrame(props: {
  /** The menu's width class, e.g. "w-[300px]": the side menu and the drawer share it. */
  widthClass: string;
  /** Drawn twice, beside the page and in the drawer; `close` shuts the drawer after a choice. */
  menu: (close: () => void) => ReactNode;
  actions: ReactNode;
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
      <main className="min-h-screen min-w-0 flex-1">
        <header className="flex items-center justify-between px-5 pb-4 pt-5 sm:px-8 lg:px-10">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setOpen(true)}
            className="rounded-xl lg:hidden"
            aria-label={t("menu.open")}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="mr-auto flex items-center gap-2">{props.actions}</div>
        </header>
        {props.children}
      </main>
    </div>
  );
}

/** What stands alone on the screen before the shell may draw: the session check, or its refusal. */
export function DashboardGate({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-codiq-canvas p-5">{children}</main>
  );
}

/** The menu's head: the lockup (ق-138: mark before word, so the row is ltr), and whose it is. */
export function MenuHead(props: { caption: string; aside?: ReactNode; children?: ReactNode }) {
  return (
    <div className="border-b border-codiq-border px-5 pb-4 pt-5">
      <div className="flex items-center gap-3">
        <div dir="ltr" className="flex items-center gap-3">
          <BrandMark className="h-11 w-11 rounded-2xl shadow-[0_8px_18px_rgba(30,111,219,0.22)]" />
          <div>
            <p className="text-[21px] font-bold tracking-[-0.04em] text-codiq-text">Codiq</p>
            <p className="mt-0.5 text-xs font-medium text-codiq-text-muted" dir="auto">
              {props.caption}
            </p>
          </div>
        </div>
        {props.aside}
      </div>
      {props.children}
    </div>
  );
}
