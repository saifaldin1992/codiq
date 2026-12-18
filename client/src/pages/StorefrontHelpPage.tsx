/**
 * Ideas study ع-15 — «الدعم والمعلومات»: one page that gathers what a shopper looks for when
 * something is wrong or unclear — how to reach the store, where his order is, and the store's
 * written policies, opened in place. Everything on it is the merchant's own data from
 * `public-config`; a block with nothing in it is not drawn, and nothing is invented.
 *
 * The first Codiq screen built from Astryx components (see components/astryx/AstryxScope):
 * the cards, headings and the policies' disclosures are Astryx's, coloured by the store.
 * It is loaded lazily by StorefrontWrapper, so the design system's stylesheet comes with it.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useParams } from "wouter";
import {
  LifeBuoy,
  Mail,
  MapPin,
  MessageCircle,
  MessagesSquare,
  PackageSearch,
  Phone,
  ReceiptText,
} from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { HStack } from "@astryxdesign/core/HStack";
import { VStack } from "@astryxdesign/core/VStack";
import { AstryxScope } from "@/components/astryx/AstryxScope";
import { useStorefront } from "@/components/StorefrontProvider";
import { type PolicyKind, type StorefrontConfig, storefrontApi } from "@/lib/storefront-api";
import { displayPhone, whatsappHref } from "@/lib/contact-links";
import { t } from "@/i18n";

const icon =
  "grid h-9 w-9 shrink-0 place-items-center rounded-xl [&>svg]:h-4 [&>svg]:w-4 " +
  "bg-[var(--storefront-accent-soft)] text-[var(--storefront-accent)]";

function Tile(props: { icon: ReactNode; title: string; hint: string }) {
  return (
    <HStack gap={3} align="start">
      <span className={icon}>{props.icon}</span>
      <VStack gap={0.5}>
        <Text weight="bold">{props.title}</Text>
        <Text type="supporting" color="secondary">
          <bdi>{props.hint}</bdi>
        </Text>
      </VStack>
    </HStack>
  );
}

type Row = { key: string; href: string | null; icon: ReactNode; title: string; hint: string };

function contactRows(contact: StorefrontConfig["contact"]): Row[] {
  const rows: Row[] = [];
  if (contact?.whatsapp) {
    const hint = displayPhone(contact.whatsapp);
    const href = whatsappHref(contact.whatsapp);
    rows.push({ key: "whatsapp", href, icon: <MessageCircle />, title: t("help.whatsapp"), hint });
  }
  if (contact?.phone) {
    const hint = displayPhone(contact.phone);
    rows.push({
      key: "phone",
      href: `tel:${contact.phone}`,
      icon: <Phone />,
      title: t("help.call"),
      hint,
    });
  }
  if (contact?.email) {
    const href = `mailto:${contact.email}`;
    rows.push({ key: "email", href, icon: <Mail />, title: t("help.email"), hint: contact.email });
  }
  const place = [contact?.addressLine, contact?.city].filter(Boolean).join(" — ");
  if (place)
    rows.push({
      key: "address",
      href: null,
      icon: <MapPin />,
      title: t("help.address"),
      hint: place,
    });
  return rows;
}

function Section(props: { title: string; children: ReactNode }) {
  return (
    <VStack gap={3} as="section">
      <Heading level={2}>{props.title}</Heading>
      {props.children}
    </VStack>
  );
}

function RowCard({ row, testId }: { row: Row; testId: string }) {
  const tile = <Tile icon={row.icon} title={row.title} hint={row.hint} />;
  return (
    <div data-testid={testId}>
      {row.href ? (
        <ClickableCard label={row.title} href={row.href} padding={4}>
          {tile}
        </ClickableCard>
      ) : (
        <Card padding={4}>{tile}</Card>
      )}
    </div>
  );
}

function ContactBlock() {
  const rows = contactRows(useStorefront().config?.contact);
  return (
    <Section title={t("help.contact")}>
      {rows.length ? (
        <Grid columns={{ minWidth: 220 }} gap={3}>
          {rows.map((row) => (
            <RowCard key={row.key} row={row} testId={`help-contact-${row.key}`} />
          ))}
        </Grid>
      ) : (
        <Text color="secondary">{t("help.noContact")}</Text>
      )}
    </Section>
  );
}

function OrderBlock({ slug }: { slug: string }) {
  const rows: Row[] = [
    {
      key: "track",
      href: null,
      icon: <PackageSearch />,
      title: t("help.track"),
      hint: t("help.trackHint"),
    },
    {
      key: "account/orders",
      href: null,
      icon: <ReceiptText />,
      title: t("help.orders"),
      hint: t("help.ordersHint"),
    },
    {
      key: "account/messages",
      href: null,
      icon: <MessagesSquare />,
      title: t("help.message"),
      hint: t("help.messageHint"),
    },
  ].map((row) => ({ ...row, href: `/store/${slug}/${row.key}` }));
  return (
    <Section title={t("help.order")}>
      <Grid columns={{ minWidth: 200 }} gap={3}>
        {rows.map((row) => (
          <RowCard key={row.key} row={row} testId={`help-${row.key}`} />
        ))}
      </Grid>
    </Section>
  );
}

/** Each written policy, opened in place: the answer to «can I return it?» without a click away. */
function PolicyBlock({ slug, kinds }: { slug: string; kinds: PolicyKind[] }) {
  const [bodies, setBodies] = useState<Partial<Record<PolicyKind, string>>>({});
  const key = kinds.join(",");
  useEffect(() => {
    let live = true;
    for (const kind of key ? (key.split(",") as PolicyKind[]) : []) {
      storefrontApi
        .policy(slug, kind)
        .then(({ policy }) => live && setBodies((had) => ({ ...had, [kind]: policy.body })))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [slug, key]);
  if (!kinds.length) return null;
  return (
    <Section title={t("help.policies")}>
      <Card padding={2}>
        {kinds.map((kind) => (
          <Collapsible
            key={kind}
            data-testid={`help-policy-${kind}`}
            defaultIsOpen={false}
            trigger={<Text weight="bold">{t(`drawer.policy.${kind}`)}</Text>}
          >
            <Text as="p" color="secondary" display="block">
              <span className="whitespace-pre-line leading-7">{bodies[kind] ?? "…"}</span>
            </Text>
          </Collapsible>
        ))}
      </Card>
    </Section>
  );
}

export default function StorefrontHelpPage() {
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const { config } = useStorefront();
  const pages = config?.pages ?? [];
  return (
    <AstryxScope>
      <div className="mx-auto max-w-3xl" data-testid="store-help">
        <VStack gap={8}>
          <HStack gap={3} align="center">
            <span className={icon}>
              <LifeBuoy />
            </span>
            <VStack gap={0.5}>
              <Heading level={1}>{t("help.title")}</Heading>
              <Text color="secondary">{t("help.lead", { store: config?.name ?? storeSlug })}</Text>
            </VStack>
          </HStack>
          <ContactBlock />
          <OrderBlock slug={storeSlug} />
          <PolicyBlock slug={storeSlug} kinds={config?.policies ?? []} />
          {pages.length ? (
            <Section title={t("help.pages")}>
              <HStack gap={4} wrap="wrap">
                {pages.map((page) => (
                  <Link key={page.slug} href={`/store/${storeSlug}/pages/${page.slug}`}>
                    {page.title}
                  </Link>
                ))}
              </HStack>
            </Section>
          ) : null}
        </VStack>
      </div>
    </AstryxScope>
  );
}
