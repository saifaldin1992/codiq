/**
 * Ideas study ل-4 — the store's settings read as ONE page with tabs: every settings screen shows
 * the row of its siblings above it, the current one marked, so the merchant moves between
 * «واجهة المتجر», «الدفع», «التوصيل»… without going back to the menu. The tabs are the menu's
 * own «الإعدادات» entries in the menu's order — one list, so the two can never disagree — and
 * each keeps its own address, so links and bookmarks still open the same screen.
 */
import { merchantNavGroups } from "@/config/navigation";
import { t } from "@/i18n";

const SETTINGS = merchantNavGroups.find((group) => group.id === "settings")?.entries ?? [];
const SETTINGS_PATHS = new Set(SETTINGS.map((entry) => entry.path));

export const isSettingsPath = (path: string) => SETTINGS_PATHS.has(path);

const scoped = (path: string, storeSlug?: string) =>
  storeSlug ? path.replace("/merchant/dashboard", `/merchant/stores/${storeSlug}/dashboard`) : path;

type Props = { path: string; storeSlug?: string; navigate: (path: string) => void };

export function SettingsTabs({ path, storeSlug, navigate }: Props) {
  return (
    <nav aria-label={t("shell.settingsTabs")} className="codiq-scroll -mx-1 mb-5 overflow-x-auto">
      <div className="flex w-max gap-1 rounded-2xl bg-codiq-neutral-soft p-1 px-1">
        {SETTINGS.map((entry) => {
          const href = scoped(entry.path, storeSlug);
          const current = entry.path === path;
          return (
            <a
              key={entry.path}
              href={href}
              aria-current={current ? "page" : undefined}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                event.preventDefault();
                navigate(href);
              }}
              className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${current ? "bg-codiq-surface text-codiq-accent shadow-sm" : "text-codiq-text-muted hover:text-codiq-text"}`}
            >
              {entry.label}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
