/**
 * A plain conversation — messages and a box to write — for the channels with no assistant and
 * no cards: the platform and a store (ر-ب), and support inside an escalated conversation.
 */
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { arMessaging as words } from "@/i18n/ar-messaging";
import { clock } from "@/lib/locale";
import { Composer } from "./Composer";
import { ThreadList } from "./ThreadList";

export type PlainMessage = {
  id: string;
  author: string;
  mine: boolean;
  body: string;
  deleted?: boolean;
  createdAt: string;
};

/** What `usePlainThread` holds, as this screen needs it. */
type Held = {
  page: unknown;
  failure: string | null;
  load: () => Promise<void>;
  send: (body: string) => Promise<boolean>;
  loadOlder: (() => Promise<void>) | null;
};

function PlainBubble({ message }: { message: PlainMessage }) {
  const look = message.mine ? "ms-auto bg-codiq-accent-soft" : "bg-codiq-surface-sunken";
  return (
    <div className={`w-fit max-w-[85%] rounded-2xl px-3 py-2 text-sm ${look}`}>
      <p className="text-[11px] font-bold text-codiq-text-secondary">
        {message.author} · <time dateTime={message.createdAt}>{clock(message.createdAt)}</time>
      </p>
      <p className="whitespace-pre-wrap">
        {message.deleted ? <i className="text-codiq-text-muted">{words.deleted}</i> : message.body}
      </p>
    </div>
  );
}

export function PlainThread(props: {
  thread: Held;
  messages: PlainMessage[];
  /** The thread is read, not written in. */
  readOnly?: boolean;
  placeholder?: string;
  testId: string;
}) {
  const { thread, testId } = props;
  if (!thread.page && thread.failure)
    return <NotRead why={thread.failure} onRetry={() => void thread.load()} />;
  if (!thread.page) return <LoadingSkeleton shape="lines" />;
  return (
    <div className="space-y-3" data-testid={testId}>
      <ThreadList messages={props.messages} loadOlder={thread.loadOlder}>
        {(message) => <PlainBubble message={message} />}
      </ThreadList>
      <Notice tone="danger">{thread.failure}</Notice>
      {props.readOnly ? null : (
        <Composer
          testId={testId}
          maxLength={4000}
          placeholder={props.placeholder}
          onSend={thread.send}
        />
      )}
    </div>
  );
}
