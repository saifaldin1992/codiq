/**
 * The merchant's side menu: the store switcher, the grouped pages with their counters (ل-2) and
 * capability states (ق-251), the one roadmap row, his profile and the way out.
 */
import type { ReactNode } from "react";
import { LogOut, Sparkles } from "lucide-react";
import { MenuHead } from "@/components/dashboard-shell/frame";
import { NavGroups, NavRow } from "@/components/dashboard-shell/nav-groups";
import { ProfileDrawer } from "@/components/merchant-profile/ProfileDrawer";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  comingSoonLabel,
  merchantNavGroups,
  merchantPrimaryEntry,
  merchantRoadmap,
  merchantRoadmapEntry,
  type NavEntry,
} from "@/config/navigation";
import { t } from "@/i18n";
import { signOut } from "@/lib/sign-out";
import { attentionForPath, useStoreAttention } from "@/lib/store-attention";
import { useNavAvailability } from "./nav-availability";

export function MerchantMenu(props: {
  location: string;
  /** Opens a page of the store on screen. */
  go: (path: string) => void;
  /** To the login page, once signed out. */
  leave: () => void;
  close: () => void;
  storeSlug?: string;
  switcher: ReactNode;
}) {
  const availability = useNavAvailability(props.storeSlug);
  const attention = useStoreAttention(props.storeSlug, props.location);
  const waiting = (entry: NavEntry) => attentionForPath(attention, entry.path);
  const open = (path: string) => {
    props.go(path);
    props.close();
  };
  async function logout() {
    await signOut();
    props.close();
    props.leave();
  }
  const mark = (entry: NavEntry) => {
    const count = waiting(entry);
    if (count > 0) return <Waiting path={entry.path} count={count} />;
    if (comingSoonLabel(entry.status) || !entry.capability) return null;
    const state = availability?.[entry.capability];
    if (!state || state.state === "AVAILABLE") return null;
    return <Unavailable capability={entry.capability} label={state.label} />;
  };
  const roadmapOpen = props.location === merchantRoadmapEntry.path;
  return (
    <div className="flex h-full flex-col">
      <MenuHead caption={t("shell.merchant.caption")}>{props.switcher}</MenuHead>
      <NavGroups
        label={t("shell.merchant.menu")}
        home={merchantPrimaryEntry}
        groups={merchantNavGroups}
        location={props.location}
        onNavigate={open}
        mark={mark}
        groupMark={(group) =>
          group.entries.some(waiting) ? (
            <span className="h-2 w-2 rounded-full bg-codiq-danger" aria-hidden />
          ) : null
        }
      >
        {/* One row for everything scheduled, so no «soon» badge sits among working screens. */}
        <NavRow
          icon={Sparkles}
          label={merchantRoadmapEntry.label}
          active={roadmapOpen}
          onClick={() => open(merchantRoadmapEntry.path)}
          className="mt-2"
        >
          <span className="ms-auto rounded-full bg-codiq-neutral-soft px-2 py-0.5 text-[11px] font-bold text-codiq-text-muted">
            {merchantRoadmap.length}
          </span>
        </NavRow>
      </NavGroups>
      <MenuFoot
        onSecurity={() => open("/merchant/dashboard/account/security")}
        onLogout={() => void logout()}
      />
    </div>
  );
}

function MenuFoot(props: { onSecurity: () => void; onLogout: () => void }) {
  return (
    <div className="m-3 rounded-[20px] bg-codiq-canvas p-3.5">
      <ProfileDrawer onSecurity={props.onSecurity} />
      <div className="mt-3 flex gap-2">
        <ThemeToggle />
        <button
          type="button"
          onClick={props.onLogout}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-codiq-border bg-codiq-surface px-3 py-2 text-xs font-bold text-codiq-text-secondary transition-colors hover:border-codiq-danger hover:text-codiq-danger"
        >
          <LogOut className="h-4 w-4" />
          {t("shell.signOut.full")}
        </button>
      </div>
    </div>
  );
}

function Waiting({ path, count }: { path: string; count: number }) {
  return (
    <span
      className="shrink-0 rounded-full bg-codiq-danger px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-codiq-on-fill"
      data-testid={`nav-attention-${path.split("/").pop()}`}
      aria-label={t("shell.attention.waiting", { count })}
    >
      {count}
    </span>
  );
}

/** The platform's word on this entry's capability, when it is not simply available. */
function Unavailable({ capability, label }: { capability: string; label: string }) {
  return (
    <span
      className="shrink-0 rounded-full bg-codiq-warning-soft px-2 py-0.5 text-[10px] font-bold text-codiq-warning"
      data-testid={`nav-availability-${capability}`}
    >
      {label}
    </span>
  );
}
