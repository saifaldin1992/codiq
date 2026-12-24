/** What the two staff dashboards (a store's team, the platform's team) share beyond the frame. */
import type { ReactNode } from "react";
import { BadgeCheck, CircleUserRound, LogOut } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { DashboardGate } from "./frame";
import { menuRowClass } from "./menu-row";
import { ON_BAR } from "./on-bar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { SectionIcon } from "@/components/ui/section-icon";

type StaffMenuEntry = {
  id: string;
  label: string;
  icon: SectionIcon;
  status: "implemented" | "placeholder";
};

export function StaffMenu<Entry extends StaffMenuEntry>(props: {
  label: string;
  entries: Entry[];
  pathOf: (entry: Entry) => string;
  base: string;
  location: string;
  onNavigate: (path: string) => void;
  /** Rows are `${testId}-${entry.id}`. */
  testId: string;
}) {
  const { base, location } = props;
  return (
    <nav
      aria-label={props.label}
      className="codiq-scroll flex-1 space-y-1 overflow-y-auto px-3 py-4"
    >
      {props.entries.map((entry) => {
        const path = props.pathOf(entry);
        const active = location === path || (path !== base && location.startsWith(`${path}/`));
        const Icon = entry.icon;
        return (
          <button
            key={entry.id}
            type="button"
            data-testid={`${props.testId}-${entry.id}`}
            onClick={() => props.onNavigate(path)}
            className={`flex w-full items-center justify-between ${menuRowClass(active)}`}
            aria-current={active ? "page" : undefined}
          >
            <span className="flex items-center gap-3">
              <Icon className="h-5 w-5 shrink-0" />
              {entry.label}
            </span>
            {entry.status === "placeholder" ? (
              <Badge tone="neutral" size="sm">{t("shell.roadmap")}</Badge>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}

/** The menu's foot: who is signed in. */
export function MenuIdentity(props: { name: string; role: string; testId?: string }) {
  return (
    <div className="m-3 flex items-center gap-2.5 rounded-[20px] bg-codiq-canvas p-3.5">
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-codiq-surface text-codiq-accent shadow-sm">
        <CircleUserRound className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <p data-testid={props.testId} className="truncate text-xs font-bold text-codiq-text">
          {props.name}
        </p>
        <p className="truncate text-[11px] text-codiq-text-muted">{props.role}</p>
      </div>
    </div>
  );
}

/** The menu head's second line: where this membership works, and what bounds it. */
export function MenuContext(props: { title: string; detail: string; children?: ReactNode }) {
  return (
    <div className="mt-3 rounded-2xl bg-codiq-canvas px-3.5 py-3">
      <p className="truncate text-xs font-bold text-codiq-text">{props.title}</p>
      <p className="mt-0.5 truncate text-[11px] text-codiq-text-muted">{props.detail}</p>
      {props.children}
    </div>
  );
}

export function StaffActions(props: { badge: string; onLogout: () => void; testId: string }) {
  return (
    <>
      <div className="hidden items-center gap-2 rounded-full border border-codiq-border bg-codiq-surface px-3 py-1.5 text-xs font-semibold text-codiq-text-secondary shadow-sm sm:flex">
        <BadgeCheck className="h-4 w-4 text-codiq-accent" /> {props.badge}
      </div>
      <ThemeToggle className={ON_BAR} />
      <Button
        variant="ghost"
        size="sm"
        onClick={props.onLogout}
        className={ON_BAR}
        data-testid={props.testId}
      >
        <LogOut className="ml-1 h-4 w-4" /> {t("shell.signOut")}
      </Button>
    </>
  );
}

/** The screen while the sign-in is being read. */
/** The session could not be asked about: why, and a button to ask again. */
export function SessionNotRead(props: { why: string; onRetry: () => unknown }) {
  return (
    <DashboardGate>
      <NotRead why={props.why} onRetry={() => void props.onRetry()} testId="session-not-read" />
    </DashboardGate>
  );
}

export function SessionCheck() {
  return (
    <DashboardGate>
      <LoadingLine className="font-semibold text-codiq-text-secondary">
        {t("shell.staff.checking")}
      </LoadingLine>
    </DashboardGate>
  );
}


export function StaffHero({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <Card as="section" look="xl" className="relative mx-5 overflow-hidden sm:mx-8 lg:mx-10">
      <p className="text-xs font-bold text-codiq-accent">{eyebrow}</p>
      <h1 className="mt-2 text-3xl font-bold text-codiq-text">{title}</h1>
      <p className="mt-2 max-w-xl text-sm leading-7 text-codiq-text-secondary">
        {t("shell.staff.permissionsHint")}
      </p>
      <div className="absolute bottom-0 right-0 h-2/3 w-1.5 rounded-tl-full bg-codiq-accent/80" />
    </Card>
  );
}
