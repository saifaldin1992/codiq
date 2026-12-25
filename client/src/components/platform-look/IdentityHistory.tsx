/** ق-508 — the looks published before, each a press away, and the brand guide's own. */
import { DEFAULT_LOOK } from "@shared/platform/identity";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { arPlatformIdentity as words } from "@/i18n/ar-platform-identity";
import { LOCALE, num } from "@/lib/locale";
import type { IdentityAdmin, IdentityVersion } from "./identity-draft";

const when = (iso: string) =>
  new Date(iso).toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" });

type Entry = { version: number; accent: string; live: string; title: string; note: string };

const entryOf = (one: IdentityVersion): Entry => ({
  ...one,
  title: words.version.replace("{n}", num(one.version)),
  note: [
    when(one.publishedAt),
    one.authorLabel,
    words[`font.${one.font}`],
    ...(one.ownLogo ? [words.ownLogo] : []),
  ].join(" · "),
});
const original: Entry = { ...DEFAULT_LOOK, version: 0, title: words.brandGuide, note: "" };

type Props = { admin: IdentityAdmin; busy: boolean; restore: (version: number) => void };

export function IdentityHistory({ admin, busy, restore }: Props) {
  return (
    <Card as="section" look="xl" className="space-y-3">
      <h2 className="text-lg font-bold text-codiq-text">{words.history}</h2>
      <p className="text-xs text-codiq-text-secondary">{words.historyHint}</p>
      <ul className="divide-y divide-codiq-border">
        {[...admin.versions.map(entryOf), original].map((entry) => (
          <li
            key={entry.version}
            data-testid={`identity-version-${entry.version}`}
            className="flex flex-wrap items-center gap-3 py-3"
          >
            <span aria-hidden className="flex gap-1">
              {[entry.accent, entry.live].map((colour) => (
                <i key={colour} className="h-6 w-6 rounded-full" style={{ background: colour }} />
              ))}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-codiq-text">{entry.title}</span>
              <span className="block text-xs text-codiq-text-secondary">{entry.note}</span>
            </span>
            {entry.version === admin.current.version ? (
              <Badge tone="success">{words.current}</Badge>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                aria-label={`${words.restore}: ${entry.title}`}
                data-testid={`identity-restore-${entry.version}`}
                onClick={() => restore(entry.version)}
              >
                {words.restore}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
