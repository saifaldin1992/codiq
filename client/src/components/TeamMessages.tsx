/**
 * «رسائل الفريق» (ر-ج, ق-265) — the team room and one-to-one lines, for a store (its owner and
 * staff) or for the platform (its owner and staff). The list on one side, the open thread on the
 * other; a colleague who has left keeps his line, read-only.
 */
import { useCallback, useEffect, useState } from "react";
import { MessagesSquare, UsersRound } from "lucide-react";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { useWhileSeen } from "@/lib/while-seen";
import { PlainThread, type PlainMessage } from "@/messaging/PlainThread";
import { usePlainThread } from "@/messaging/usePlainThread";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { SelectField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { num } from "@/lib/locale";

type Member = { kind: string; id: string; name: string };
type Line = { id: string; with: Member & { left: boolean }; unread: number };
type Inbox = { room: { id: string; unread: number }; directs: Line[]; members: Member[] };
/** One page of a thread, newest last, and the cursor to the older ones. */
type ThreadPage = { messages: PlainMessage[]; nextCursor: string | null };
type TeamRoute = { team: "store"; storeSlug: string } | { team: "platform" };

const POLL_MS = 15_000;

/** Both addresses written out in full, so the route guard sees who calls what. */
function teamUrl(route: TeamRoute): string {
  if (route.team === "platform") {
    const url = "/api/platform/team-messages";
    return url;
  }
  const url = `/api/merchant/stores/${encodeURIComponent(route.storeSlug)}/team-messages`;
  return url;
}
const badge = (count: number) =>
  count ? (
    <span className="rounded-full bg-codiq-accent px-1.5 text-[10px] text-codiq-on-fill">
      {num(count)}
    </span>
  ) : null;
const row = (active: boolean) =>
  `flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-sm ${
    active ? "bg-codiq-accent-soft font-bold" : "hover:bg-codiq-surface-sunken"
  }`;

function OpenLine({ url, line }: { url: string; line: Line | null }) {
  const thread = usePlainThread<ThreadPage>(url);
  return (
    <div className="space-y-2">
      {line?.with.left ? (
        <p className="text-xs text-codiq-text-muted" data-testid="team-left">
          لم يعد {line.with.name} في الفريق — المحادثة للقراءة فقط.
        </p>
      ) : null}
      <PlainThread
        thread={thread}
        messages={thread.messages}
        readOnly={line?.with.left}
        placeholder="اكتب لفريقك"
        testId="team-thread"
      />
    </div>
  );
}

function LineList({
  inbox,
  openId,
  onOpen,
  onStart,
}: {
  inbox: Inbox;
  openId: string;
  onOpen: (id: string) => void;
  onStart: (member: Member) => void;
}) {
  return (
    <nav className="space-y-1" data-testid="team-lines">
      <button
        type="button"
        className={row(openId === inbox.room.id)}
        onClick={() => onOpen(inbox.room.id)}
      >
        <span className="flex items-center gap-2">
          <UsersRound className="h-4 w-4" /> غرفة الفريق
        </span>
        {badge(inbox.room.unread)}
      </button>
      {inbox.directs.map((line) => (
        <button
          key={line.id}
          type="button"
          className={row(openId === line.id)}
          onClick={() => onOpen(line.id)}
        >
          <span>
            {line.with.name}
            {line.with.left ? (
              <span className="text-xs text-codiq-text-muted"> · غادر</span>
            ) : null}
          </span>
          {badge(line.unread)}
        </button>
      ))}
      {inbox.members.length ? (
        <SelectField
          value=""
          onChange={(event) => {
            const member = inbox.members.find((m) => `${m.kind}:${m.id}` === event.target.value);
            if (member) onStart(member);
          }}
          aria-label="راسل زميلاً"
          fieldSize="sm"
          className="mt-2"
          data-testid="team-start"
        >
          <option value="">راسل زميلاً…</option>
          {inbox.members.map((m) => (
            <option key={`${m.kind}:${m.id}`} value={`${m.kind}:${m.id}`}>
              {m.name}
            </option>
          ))}
        </SelectField>
      ) : null}
    </nav>
  );
}

/** The room and the lines, kept fresh while the page is seen, and which one is open. */
function useTeamInbox(url: string) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const read = useCallback(
    async (background = false) => {
      const next = await call<Inbox>(url, { background });
      setInbox(next);
      setOpenId((current) => current ?? next.room.id);
      setFailure(null);
    },
    [url]
  );
  const load = useCallback(
    () => read().catch((error: Error) => setFailure(error.message)),
    [read]
  );
  useEffect(() => {
    void load();
  }, [load]);
  useWhileSeen(POLL_MS, () => read(true));
  return { inbox, openId, setOpenId, failure, setFailure, load };
}

/** The platform team's screen, for the owner's and the staff's shells. */
export const PlatformTeamMessages = () => <TeamMessages team="platform" />;

export function TeamMessages(props: TeamRoute) {
  const url = teamUrl(props);
  const { inbox, openId, setOpenId, failure, setFailure, load } = useTeamInbox(url);
  const start = (member: Member) =>
    void call<{ thread: { id: string } }>(`${url}/direct`, {
      method: "POST",
      body: JSON.stringify({ to: { kind: member.kind, id: member.id } }),
    })
      .then((result) => load().then(() => setOpenId(result.thread.id)))
      .catch((error: Error) => setFailure(error.message));
  const line = inbox?.directs.find((d) => d.id === openId) ?? null;
  return (
    <Card
      as="section"
      look="lg line"
      className="grid gap-4 md:grid-cols-[220px_1fr]"
      data-testid="team-messages"
    >
      <div className="space-y-2">
        <h2 className="flex items-center gap-2 text-lg font-black">
          <MessagesSquare className="h-5 w-5" /> رسائل الفريق
        </h2>
        {inbox ? <Notice tone="danger">{failure}</Notice> : null}
        {!inbox && failure ? <NotRead why={failure} onRetry={() => void load()} /> : null}
        {inbox && openId ? (
          <LineList
            inbox={inbox}
            openId={openId}
            onOpen={(id) => {
              setOpenId(id);
              void load();
            }}
            onStart={start}
          />
        ) : null}
      </div>
      {openId ? (
        <OpenLine key={openId} url={`${url}/${encodeURIComponent(openId)}`} line={line} />
      ) : null}
    </Card>
  );
}
