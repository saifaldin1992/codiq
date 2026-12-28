/**
 * «رسائل التجّار ← الإعلانات» — a notice to every merchant, or to those with a store in a
 * governorate and/or on a plan (Samsung Members «Notices»). The list shows how many of its
 * recipients have read each one. Nobody replies to a notice.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { GOVERNORATES } from "@shared/geo/governorates";
import { usePaged } from "@/messaging/usePaged";
import { askReach } from "@/lib/ask-reach";
import { useAct } from "@/hooks/useAct";
import { NotRead } from "@/components/ui/not-read";
import { num } from "@/lib/locale";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { PlanSelect, planName, usePlanNames } from "@/components/platform-services/plan-select";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { planTitle } from "@shared/plans/plan-name";

type Broadcast = {
  id: string;
  title: string;
  body: string;
  audiencePlan: string | null;
  audienceGovernorate: string | null;
  recipients: number;
  reads: number;
  createdAt: string;
};
const governorateName = (key: string | null) =>
  GOVERNORATES.find((entry) => entry.key === key)?.ar ?? key;

type Plans = ReturnType<typeof usePlanNames>;
type Audience = Pick<Broadcast, "audienceGovernorate" | "audiencePlan">;

function audienceOf(to: Audience, plans: Plans) {
  const parts = [
    to.audienceGovernorate ? `محافظة ${governorateName(to.audienceGovernorate)}` : null,
    to.audiencePlan ? planTitle(planName(plans, to.audiencePlan)) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" و") : "كلّ التجّار";
}

/** Who receives it: a governorate, a plan, both, or — left empty — every merchant. */
function AudienceFields({
  plans,
  governorate,
  plan,
  onGovernorate,
  onPlan,
}: {
  plans: Plans;
  governorate: string;
  plan: string;
  onGovernorate: (value: string) => void;
  onPlan: (value: string) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <SelectField
        value={governorate}
        onChange={(event) => onGovernorate(event.target.value)}
        aria-label="المحافظة"
      >
        <option value="">كلّ المحافظات</option>
        {GOVERNORATES.map((entry) => (
          <option key={entry.key} value={entry.key}>
            {entry.ar}
          </option>
        ))}
      </SelectField>
      <PlanSelect
        plans={plans}
        value={plan}
        onChange={onPlan}
        empty={t("subjects.anyPlan")}
        testId="broadcast-plan"
      />
    </div>
  );
}

const EMPTY = { title: "", body: "", governorate: "", plan: "" };

/** ق-496: a notice cannot be taken back: it asks, and says who gets it and how many they are. */
function useBroadcast(plans: Plans, onSent: () => void) {
  const [draft, setDraft] = useState(EMPTY);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const send = () =>
    act(async () => {
      setFailure(null);
      setNotice(null);
      const { governorate, plan } = draft;
      const title = draft.title.trim();
      const who = audienceOf({ audienceGovernorate: governorate, audiencePlan: plan }, plans);
      const question = t("reach.broadcast", { name: title, who });
      if (!(await askReach(question, t("reach.broadcastYes"), { governorate, plan }))) return;
      const { broadcast } = await call<{ broadcast: Broadcast }>(
        "/api/platform/messages/broadcasts",
        {
          method: "POST",
          body: JSON.stringify({
            title,
            body: draft.body.trim(),
            ...(governorate ? { governorate } : {}),
            ...(plan ? { plan } : {}),
          }),
        }
      );
      setDraft({ ...draft, title: "", body: "" });
      setNotice(t("reach.sent", { n: broadcast.recipients }));
      onSent();
    });
  const change = (part: Partial<typeof EMPTY>) => setDraft((was) => ({ ...was, ...part }));
  return { draft, change, busy, failure, notice, send };
}

function Composer({ plans, onSent }: { plans: Plans; onSent: () => void }) {
  const { draft, change, busy, failure, notice, send } = useBroadcast(plans, onSent);
  return (
    <div className="space-y-2" data-testid="broadcast-composer">
      <TextField
        value={draft.title}
        onChange={(event) => change({ title: event.target.value })}
        maxLength={120}
        placeholder="العنوان"
        aria-label="عنوان الإعلان"
        data-testid="broadcast-title"
      />
      <TextAreaField
        value={draft.body}
        onChange={(event) => change({ body: event.target.value })}
        rows={3}
        maxLength={4000}
        placeholder="نصّ الإعلان"
        aria-label="نصّ الإعلان"
        data-testid="broadcast-body"
      />
      <AudienceFields
        plans={plans}
        governorate={draft.governorate}
        plan={draft.plan}
        onGovernorate={(governorate) => change({ governorate })}
        onPlan={(plan) => change({ plan })}
      />
      <Button
        size="sm"
        disabled={busy || !draft.title.trim() || !draft.body.trim()}
        onClick={() => void send()}
      >
        أرسل الإعلان
      </Button>
      <Notice tone="danger">{failure}</Notice>
      <Notice tone="success" testId="broadcast-sent">
        {notice}
      </Notice>
    </div>
  );
}

export function PlatformBroadcasts() {
  const list = usePaged<Broadcast>("/api/platform/messages/broadcasts", "broadcasts");
  const plans = usePlanNames();
  return (
    <div className="space-y-4" data-testid="platform-broadcasts">
      <Composer plans={plans} onSent={() => void list.reload()} />
      {list.failure ? <NotRead why={list.failure} onRetry={() => void list.reload()} /> : null}
      <ul className="space-y-2">
        {list.rows?.map((row) => (
          <li key={row.id} className="rounded-xl border border-codiq-border p-3">
            <p className="font-bold">{row.title}</p>
            <p className="text-xs text-codiq-text-muted" data-testid="broadcast-reads">
              {audienceOf(row, plans)} · قرأه {num(row.reads)} من {num(row.recipients)}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{row.body}</p>
          </li>
        ))}
      </ul>
      <LoadMoreButton cursor={list.nextCursor} busy={list.busy} onLoad={list.more} />
    </div>
  );
}
