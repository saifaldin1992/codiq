/**
 * Ideas study ج-9 — «رسالة بعد الطلب»: the merchant's own words, shown to the shopper right after
 * an order is created, under the platform's confirmation line. Empty means the line alone.
 */
import { useEffect, useState, type FormEvent } from "react";
import { HeartHandshake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { arOrderThanks as t } from "@/i18n/ar-order-thanks";
import { Notice } from "@/components/ui/notice";
import { Card, useSection, type Settings } from "./kit";

const MAX = 300;
type CardProps = { settings: Settings; base: string; onSaved: (settings: Settings) => void };

export function OrderThanksCard({ settings, base, onSaved }: CardProps) {
  const [text, setText] = useState(settings.orderThanksText ?? "");
  const { busy, error, save } = useSection(base, onSaved);
  useEffect(() => setText(settings.orderThanksText ?? ""), [settings.orderThanksText]);
  return (
    <Card icon={HeartHandshake} title={t.title} hint={t.hint} testId="storefront-order-thanks">
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void save({ orderThanksText: text });
        }}
        className="space-y-3"
      >
        <label className="block space-y-1.5 text-xs font-bold text-codiq-text-secondary">
          {t.label}
          <textarea
            data-testid="order-thanks-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MAX}
            rows={3}
            placeholder={t.placeholder}
            className="w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm font-normal text-codiq-text"
          />
        </label>
        <p className="text-xs text-codiq-text-muted">
          {t.empty} · {text.length}/{MAX}
        </p>
        {error ? <Notice tone="danger" size="sm">{error}</Notice> : null}
        <Button type="submit" data-testid="order-thanks-save" disabled={busy}>
          {t.save}
        </Button>
      </form>
    </Card>
  );
}
