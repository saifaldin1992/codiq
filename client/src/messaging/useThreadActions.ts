/**
 * What a person does in an open conversation — writes, deletes, closes, rates, blocks, silences
 * its mail, reports, raises it to Codiq — each saying its failure on the thread.
 */
import { askConfirm } from "@/components/ui/confirm-dialog";
import { arMessaging as words } from "@/i18n/ar-messaging";
import { wroteSince } from "./in-order";
import type { Conversation, RatingInput, ReportInput, ThreadApi } from "./types";
import { errorText, type useThread } from "./useThread";

type State = ReturnType<typeof useThread>;
type Said = { body?: string; action?: string };

/** Writing: the answer brings what the other side wrote meanwhile (ق-484). */
function useSend(api: ThreadApi, state: State) {
  return async (input: Said) => {
    const last = state.lastId();
    try {
      const answer = await api.send({ ...input, ...(last ? { after: last } : {}) });
      state.merge(answer.messages);
      state.moved(answer.conversation);
    } catch (error) {
      const looked = await state.catchUp().then(
        () => true,
        () => false
      );
      if (!looked || !wroteSince(state.held.current, last, input.body)) {
        state.setFailure(errorText(error));
        return false;
      }
    }
    state.setFailure(null);
    return true;
  };
}

/** Report and escalate (ر-ب): a failure shows on the thread, and the caller's form stays open. */
function useSafetyActions(api: ThreadApi, state: State) {
  const failed = (error: unknown) => {
    state.setFailure(errorText(error));
    throw error;
  };
  const report = (id: string, input: ReportInput) =>
    api.report(id, input).then(() => state.setFailure(null), failed);
  // Raising writes a note into the thread: read what came after the last message.
  const escalate = (reason: string) =>
    api.escalate(reason).then((result) => {
      state.moved(result.conversation);
      state.setFailure(null);
      return state.catchUp().catch(() => undefined);
    }, failed);
  return { report, escalate };
}

export function useThreadActions(api: ThreadApi, state: State) {
  const send = useSend(api, state);
  const failed = (error: unknown) => state.setFailure(errorText(error));
  const remove = async (id: string) => {
    const sure = await askConfirm(words.askDelete, {
      detail: words.askDeleteDetail,
      confirmLabel: words.confirmDelete,
      destructive: true,
    });
    const message = state.held.current.find((one) => one.id === id);
    if (!sure || !message) return;
    const gone = { ...message, deleted: true, body: "", card: null };
    await api.remove(id).then(() => state.merge([gone]), failed);
  };
  const settle = (work: Promise<{ conversation: Conversation }>) =>
    work.then((result) => state.moved(result.conversation), failed);
  const block = (on: boolean) => void settle(api.block(on));
  // Closing writes the rating card into the thread: read what came after the last message.
  const close = () => void settle(api.close()).then(() => state.catchUp().catch(() => undefined));
  const rate = (input: RatingInput) => (api.rate ? settle(api.rate(input)) : Promise.resolve());
  const mute = (muted: boolean) => {
    const { conversation } = state;
    void api
      .mute(muted)
      .then(() => conversation && state.moved({ ...conversation, muted }), failed);
  };
  return { send, remove, block, close, rate, mute, ...useSafetyActions(api, state) };
}
