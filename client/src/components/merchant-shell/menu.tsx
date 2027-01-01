/**
 * The merchant's side menu: the store switcher, the grouped pages with their counters (ل-2) and
 * capability states (ق-251), «شنو الجاي», his profile and the way out.
 */
import type { ReactNode } from "react";
import { MenuHead } from "@/components/dashboard-shell/frame";
import { MenuLeave } from "@/components/dashboard-shell/menu-leave";
import { NavGroups, NavRow } from "@/components/dashboard-shell/nav-groups";
import { ProfileDrawer } from "@/components/merchant-profile/ProfileDrawer";
import { merchantRoadmap } from "@/config/merchant-coming";
import { merchantMenu } from "@/config/merchant-nav";
import type { NavEntry } from "@/config/nav-types";
import { t } from "@/i18n";
import { forgetThisPhone } from "@/lib/merchant-push";
import { signOut } from "@/lib/sign-out";
import { attentionForPath, type AttentionCounts } from "@/lib/store-attention";
import type { useStoreMenu } from "./store-menu";
import { Badge } from "@/components/ui/badge";
import { sectionIcon } from "@/components/ui/section-icon";
import { num } from "@/lib/locale";

const ROADMAP = sectionIcon("sparkle");

export function MerchantMenu(props: {
  menu: ReturnType<typeof useStoreMenu>;
  attention: AttentionCounts | null;
  location: string;
  /** Opens a page of the store on screen. */
  go: (path: string) => void;
  /** To the login page, once signed out. */
  leave: () => void;
  close: () => void;
  switcher: ReactNode;
}) {
  const waiting = (entry: NavEntry) => attentionForPath(props.attention, entry.path);
  const open = (path: string) => {
    props.go(path);
    props.close();
  };
  async function logout() {
    await forgetThisPhone();
    await signOut();
    props.close();
    props.leave();
  }
  const mark = (entry: NavEntry) => {
    const count = waiting(entry);
    if (count > 0) return <Waiting path={entry.path} count={count} />;
    const state = entry.capability && props.menu.availability[entry.capability];
    if (!state || state.state === "AVAILABLE") return null;
    return <Unavailable capability={entry.capability!} label={state.label} />;
  };
  return (
    <div className="flex h-full flex-col">
      <MenuHead caption={t("shell.merchant.caption")}>{props.switcher}</MenuHead>
      <NavGroups
        label={t("shell.merchant.menu")}
        home={merchantMenu.home}
        groups={props.menu.groups}
        location={props.location}
        onNavigate={open}
        mark={mark}
        groupMark={(group) =>
          group.entries.some(waiting) ? (
            <span className="h-2 w-2 rounded-full bg-codiq-danger" aria-hidden />
          ) : null
        }
      >
        <NavRow
          icon={ROADMAP}
          label={t("menu.coming")}
          active={props.location === merchantRoadmap}
          onClick={() => open(merchantRoadmap)}
          className="mt-4"
        />
      </NavGroups>
      <div className="m-3 rounded-[20px] bg-codiq-canvas p-3.5">
        <ProfileDrawer onSecurity={() => open("/merchant/dashboard/account/security")} />
        <MenuLeave onLogout={() => void logout()} className="mt-3" />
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
      {num(count)}
    </span>
  );
}

/** The platform's word on this entry's capability, when it is not simply available. */
function Unavailable({ capability, label }: { capability: string; label: string }) {
  return (
    <Badge tone="warning" size="sm" data-testid={`nav-availability-${capability}`}>
      {label}
    </Badge>
  );
}
