/**
 * «شنو الجاي» (ق-407) — everything not built yet, in one place and under the section it will open
 * in: the menus hold working screens only, and a person comes here on purpose. When each will be
 * built is not promised (ق-457).
 */
import { Card } from "@/components/ui/card";
import type { ComingPart } from "@/config/nav-types";
import { t } from "@/i18n";

export function RoadmapPanel({ parts }: { parts: ComingPart[] }) {
  return (
    <Card look="xl" className="max-w-[760px]" data-testid="roadmap">
      <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {parts.map((part) => (
          <div key={part.word}>
            <dt className="text-xs font-bold text-codiq-accent">{t(part.word)}</dt>
            {part.items.map((item) => (
              <dd key={item} className="mt-1.5 text-sm font-semibold text-codiq-text">
                {t(item)}
              </dd>
            ))}
          </div>
        ))}
      </dl>
    </Card>
  );
}
