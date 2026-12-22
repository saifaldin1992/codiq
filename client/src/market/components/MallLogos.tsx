/** The first shops of a mall, their logos overlapping in a row; a shop without one gets an icon. */
import { Store } from "lucide-react";
import { IconTile } from "@/components/ui/icon-tile";

const ROUND = "h-8 w-8 rounded-full border-2 border-codiq-surface";

export function MallLogos({ logos }: { logos: { slug: string; logoUrl: string | null }[] }) {
  return (
    <div className="flex -space-x-2 space-x-reverse">
      {logos.map(({ slug, logoUrl }) =>
        logoUrl ? (
          <img key={slug} src={logoUrl} alt="" loading="lazy" className={`${ROUND} object-cover`} />
        ) : (
          <IconTile key={slug} icon={Store} size="sm" className={ROUND} />
        )
      )}
    </div>
  );
}
