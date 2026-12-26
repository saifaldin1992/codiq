/**
 * The head of a dashboard page: where it is, its name, and a line about it. On a phone it is
 * the name alone, so what the page was opened for is seen before any scrolling (ق-457 for the
 * money pages, ق-514 for all). `whole`: a page that is nothing but its head keeps all of it.
 */
import { ChevronLeft } from "lucide-react";
import type { CSSProperties } from "react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import type { SectionIcon } from "@/components/ui/section-icon";

const BARE =
  "max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none max-sm:ring-0";

export function PageHead(props: {
  page: { group: string; label: string };
  detail: string;
  icon?: SectionIcon;
  background?: CSSProperties;
  whole: boolean;
}) {
  const { page } = props;
  const small = !props.whole;
  const roomy = small ? "max-sm:hidden" : "";
  const bare = small ? BARE : "";
  return (
    <Card
      as="section"
      look="xl"
      className={`relative mx-5 overflow-hidden sm:mx-8 lg:mx-10 ${bare}`}
    >
      <div className={`absolute inset-0 ${roomy}`} style={props.background} />
      <div className="relative z-10 flex max-w-3xl items-start gap-4">
        {props.icon ? (
          <IconTile
            icon={props.icon}
            className={`shadow-[0_8px_18px_color-mix(in_srgb,var(--codiq-accent-fill)_11%,transparent)] ${roomy}`}
          />
        ) : null}
        <div>
          <div
            className={`mb-2 flex items-center gap-2 text-xs font-semibold text-codiq-text-muted ${roomy}`}
          >
            {page.group ? (
              <>
                <span>{page.group}</span>
                <ChevronLeft className="h-3.5 w-3.5" />
                <span className="text-codiq-accent">{page.label}</span>
              </>
            ) : null}
          </div>
          <h1
            className={`font-bold text-codiq-text sm:text-[34px] ${small ? "text-lg" : "text-3xl"}`}
          >
            {page.label}
          </h1>
          <p className={`mt-2 max-w-xl text-sm leading-7 text-codiq-text-secondary ${roomy}`}>
            {props.detail}
          </p>
        </div>
      </div>
      <div
        className={`absolute bottom-0 right-0 h-2/3 w-1.5 rounded-tl-full bg-codiq-accent/80 ${roomy}`}
      />
    </Card>
  );
}
