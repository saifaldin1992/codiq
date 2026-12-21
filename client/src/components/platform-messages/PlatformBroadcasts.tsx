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
import { LOCALE } from "@/lib/locale";
import { Notice } from "@/components/ui/notice";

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
const input =
  "w-full rounded-xl border border-codiq-border bg-codiq-surface p-2 text-sm";
const n = (value: number) => value.toLocaleString(LOCALE);
const governorateName = (key: string | null) =>
  GOVERNORATES.find((entry) => entry.key === key)?.ar ?? key;

function audienceOf(row: Broadcast) {
  const parts = [
    row.audienceGovernorate ? `محافظة ${governorateName(row.audienceGovernorate)}` : null,
    row.audiencePlan ? `خطّة ${row.audiencePlan}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" و") : "كلّ التجّار";
}

/** Who receives it: a governorate, a plan code, both, or — left empty — every merchant. */
function AudienceFields({
  governorate,
  plan,
  onGovernorate,
  onPlan,
}: {
  governorate: string;
  plan: string;
  onGovernorate: (value: string) => void;
  onPlan: (value: string) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <select
        value={governorate}
        onChange={(event) => onGovernorate(event.target.value)}
        aria-label="المحافظة"
        className={input}
      >
        <option value="">كلّ المحافظات</option>
        {GOVERNORATES.map((entry) => (
          <option key={entry.key} value={entry.key}>
            {entry.ar}
          </option>
        ))}
      </select>
      <input
        value={plan}
        onChange={(event) => onPlan(event.target.value)}
        placeholder="رمز الخطّة (اختياريّ)"
        aria-label="رمز الخطّة"
        dir="ltr"
        className={input}
      />
    </div>
  );
}

function Composer({ onSent }: { onSent: () => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [plan, setPlan] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const send = () =>
    void call("/api/platform/messages/broadcasts", {
      method: "POST",
      body: JSON.stringify({
        title: title.trim(),
        body: body.trim(),
        ...(governorate ? { governorate } : {}),
        ...(plan.trim() ? { plan: plan.trim() } : {}),
      }),
    })
      .then(() => {
        setTitle("");
        setBody("");
        setFailure(null);
        onSent();
      })
      .catch((error: Error) => setFailure(error.message));
  return (
    <div className="space-y-2" data-testid="broadcast-composer">
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={120}
        placeholder="العنوان"
        aria-label="عنوان الإعلان"
        className={input}
        data-testid="broadcast-title"
      />
      <textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={3}
        maxLength={4000}
        placeholder="نصّ الإعلان"
        aria-label="نصّ الإعلان"
        className={input}
        data-testid="broadcast-body"
      />
      <AudienceFields
        governorate={governorate}
        plan={plan}
        onGovernorate={setGovernorate}
        onPlan={setPlan}
      />
      <Button size="sm" disabled={!title.trim() || !body.trim()} onClick={send}>
        أرسل الإعلان
      </Button>
      {failure ? <Notice tone="danger">{failure}</Notice> : null}
    </div>
  );
}

export function PlatformBroadcasts() {
  const list = usePaged<Broadcast>("/api/platform/messages/broadcasts", "broadcasts");
  return (
    <div className="space-y-4" data-testid="platform-broadcasts">
      <Composer onSent={() => void list.reload()} />
      {list.failure ? <Notice tone="danger">{list.failure}</Notice> : null}
      <ul className="space-y-2">
        {list.rows?.map((row) => (
          <li key={row.id} className="rounded-xl border border-codiq-border p-3">
            <p className="font-bold">{row.title}</p>
            <p className="text-xs text-codiq-text-muted" data-testid="broadcast-reads">
              {audienceOf(row)} · قرأه {n(row.reads)} من {n(row.recipients)}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{row.body}</p>
          </li>
        ))}
      </ul>
      <LoadMoreButton cursor={list.nextCursor} busy={list.busy} onLoad={list.more} />
    </div>
  );
}
