/**
 * ق-516 — «رصيد الرسائل»: how many codes the merchant has left, what each message takes, and where
 * every one went.
 */
import "@/i18n/for-message-credit"; // first: its words
import { useState } from "react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { Chip } from "@/components/ui/chip";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { day, dayTime, iqd, num } from "@/lib/locale";
import { useDashboardResource } from "@/lib/use-dashboard-resource";
import { usePaged } from "@/messaging/usePaged";
import { countedCodes } from "./codes";
import { lowWords } from "./low-words";
import { CreditBar, Row, Section } from "./parts";

type Channel = "whatsapp" | "sms";
interface Credit {
  allowance: number;
  monthly: number;
  extra: number;
  left: number;
  low: boolean;
  renewsAt: string;
  costs: Record<Channel, number>;
  /** False until a message company is tied. */
  sending: boolean;
}
interface Entry {
  id: string;
  kind: "order_code" | "sign_in_code" | "topup" | "start_gift";
  channel: Channel | null;
  units: number;
  amountIqd: number | null;
  orderNumber: string | null;
  createdAt: string;
}

function Left({ credit }: { credit: Credit }) {
  const { allowance, monthly, extra, left } = credit;
  return (
    <Section title={t("credit.left")} testId="credit-left">
      <p className="text-4xl font-black text-codiq-text" data-testid="credit-total">
        {countedCodes(left)}
      </p>
      <CreditBar
        parts={[monthly, extra]}
        whole={allowance + extra}
        label={t("credit.bar", { monthly, extra })}
      />
      <ul>
        <Row
          testId="credit-monthly"
          name={t("credit.monthly")}
          hint={t("credit.monthly.hint", {
            count: countedCodes(allowance),
            day: day(credit.renewsAt),
          })}
        >
          {num(monthly)}
        </Row>
        <Row testId="credit-extra" name={t("credit.extra")} hint={t("credit.extra.hint")}>
          {num(extra)}
        </Row>
      </ul>
    </Section>
  );
}

function Costs({ costs }: { costs: Credit["costs"] }) {
  return (
    <Section title={t("credit.costs")} testId="credit-costs">
      <ul>
        <Row name={t("credit.cost.whatsapp")}>{countedCodes(costs.whatsapp)}</Row>
        <Row name={t("credit.cost.sms")}>{countedCodes(costs.sms)}</Row>
        <Row name={t("credit.cost.market")}>{t("credit.cost.free")}</Row>
      </ul>
    </Section>
  );
}

function EntryRow({ entry }: { entry: Entry }) {
  const { kind, channel, orderNumber, units } = entry;
  const spent = orderNumber
    ? t("credit.line.order", { number: orderNumber })
    : t(kind === "sign_in_code" ? "credit.line.signIn" : "credit.line.code");
  const added =
    kind === "topup"
      ? t("credit.line.topup", { amount: iqd(entry.amountIqd ?? 0) })
      : kind === "start_gift" && t("credit.line.startGift");
  const time = dayTime(entry.createdAt);
  return (
    <Row
      testId={`credit-entry-${kind}`}
      name={added || spent}
      hint={channel ? t("credit.line.at", { channel: t(`credit.filter.${channel}`), time }) : time}
    >
      {`${units < 0 ? "−" : "+"} ${num(Math.abs(units))}`}
    </Row>
  );
}

const FILTERS = ["all", "whatsapp", "sms"] as const;

function Entries() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const query = filter === "all" ? "" : `?channel=${filter}`;
  const list = usePaged<Entry>(`/api/merchant/message-credit/entries${query}`, "entries");
  return (
    <Section title={t("credit.where")} testId="credit-entries">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((one) => (
          <Chip
            key={one}
            on={filter === one}
            onClick={() => setFilter(one)}
            data-testid={`credit-filter-${one}`}
          >
            {t(`credit.filter.${one}`)}
          </Chip>
        ))}
      </div>
      {list.failure ? <NotRead why={list.failure} onRetry={() => void list.reload()} /> : null}
      {list.rows || list.failure ? null : <LoadingLine />}
      {list.rows?.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">{t("credit.none")}</p>
      ) : null}
      <ul>
        {list.rows?.map((entry) => (
          <EntryRow key={entry.id} entry={entry} />
        ))}
      </ul>
      <LoadMoreButton cursor={list.nextCursor} busy={list.busy} onLoad={list.more} />
    </Section>
  );
}

export function MerchantCredit() {
  const { data, failure, reload } = useDashboardResource<Credit>(
    "/api/merchant/message-credit",
    t("credit.notRead")
  );
  if (failure) return <NotRead why={failure} onRetry={reload} />;
  if (!data) return <LoadingLine />;
  const warning = data.sending && data.low ? lowWords(data.left) : null;
  return (
    <div className="space-y-4" data-testid="message-credit">
      <Notice tone="warning" testId="credit-low">
        {warning && `${warning.title} ${warning.text}`}
      </Notice>
      {data.sending ? null : (
        <p className="text-sm leading-7 text-codiq-text-muted" data-testid="credit-off">
          {t("credit.off")}
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Left credit={data} />
          <Costs costs={data.costs} />
        </div>
        <Entries />
      </div>
    </div>
  );
}
