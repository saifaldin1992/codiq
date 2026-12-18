/**
 * The storefront menu's two lists of links below «حسابي»: the merchant's campaign pages (م-7 —
 * a collection he put in the menu) and his written policies. Moved out of StorefrontShell so the
 * shell stays the frame and each list owns its own words.
 */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { SheetClose } from "@/components/ui/sheet";
import { type PolicyKind, storefrontApi } from "@/lib/storefront-api";
import { t } from "@/i18n";

const heading =
  "mt-4 px-3 text-[11px] font-bold uppercase tracking-wide text-[var(--storefront-muted)]";
const link = "block rounded-xl px-3 py-2 text-sm hover:bg-[var(--storefront-accent-soft)]";

function LinkList(props: { title: string; testId: string; links: [string, string][] }) {
  if (!props.links.length) return null;
  return (
    <>
      <p className={heading}>{props.title}</p>
      <ul className="mt-1 space-y-0.5" data-testid={props.testId}>
        {props.links.map(([href, label]) => (
          <li key={href}>
            <SheetClose asChild>
              <Link href={href} className={link}>
                {label}
              </Link>
            </SheetClose>
          </li>
        ))}
      </ul>
    </>
  );
}

export function DrawerCampaigns({ slug }: { slug: string }) {
  const [links, setLinks] = useState<[string, string][]>([]);
  useEffect(() => {
    let live = true;
    storefrontApi
      .collections(slug)
      .then(({ collections }) => {
        if (!live) return;
        const menu = collections.filter((row) => row.showInMenu);
        setLinks(menu.map((row) => [`/store/${slug}/collections/${row.id}`, row.title]));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slug]);
  return <LinkList title={t("campaign.menu")} testId="drawer-campaigns" links={links} />;
}

export function DrawerPolicies({ slug, policies }: { slug: string; policies?: PolicyKind[] }) {
  const links = (policies ?? []).map((kind): [string, string] => [
    `/store/${slug}/policies/${kind}`,
    t(`drawer.policy.${kind}`),
  ]);
  // ع-15: the page that gathers contact, the order's whereabouts and these same policies.
  links.unshift([`/store/${slug}/help`, t("help.link")]);
  return <LinkList title={t("drawer.policies")} testId="drawer-policies" links={links} />;
}
