/**
 * The service desk around a conversation (the owner's «as Samsung's customer service»): either
 * side closes it when the matter is done, the customer is then asked how it went, and each side may
 * silence the mail about unread messages in it.
 */
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import {
  conversationFor,
  conversationView,
  isBuyer,
  partyKey,
  type BuyerParty,
  type Party,
} from "./access.js";
import { append } from "./thread.js";

/** Far enough to mean «until I turn it back on». */
const MUTED_FOR_GOOD = new Date("9999-12-31T00:00:00Z");

/**
 * Closing ends the round: the assistant leaves the floor, and the customer finds a rating card in
 * the thread — «was it resolved?» and a score of one to five. Closing a closed conversation changes
 * nothing.
 */
export async function closeConversation(party: Party, conversationId: string) {
  const row = await conversationFor(party, conversationId);
  if (row.status !== "closed") {
    const closedAt = new Date();
    const body = isBuyer(party)
      ? "أغلقتَ المحادثة. هل حُلّ ما راسلت المتجر بشأنه؟ قيّم الخدمة:"
      : "أغلق المتجر المحادثة. هل حُلّ ما راسلت المتجر بشأنه؟ قيّم الخدمة:";
    await append(
      row,
      [{ author: { kind: "assistant" }, draft: { kind: "card", body, card: { type: "rating" } } }],
      { status: "closed", closedAt, assistantActive: false, assistantMisses: 0 }
    );
  }
  return { conversation: conversationView(party, await conversationFor(party, row.id)) };
}

/** One rating per closing. A conversation reopened and closed again is rated again. */
export async function rateConversation(
  party: BuyerParty,
  conversationId: string,
  input: { score: number; resolved: boolean; comment?: string }
) {
  const row = await conversationFor(party, conversationId);
  if (row.status !== "closed" || !row.closedAt)
    throw new HttpError(409, "CONVERSATION_NOT_CLOSED", "تُقيَّم المحادثة بعد إغلاقها.");
  const db = await dbForStoreWrite(row.storeId);
  try {
    await db.conversationRating.create({
      data: {
        conversationId: row.id,
        storeId: row.storeId,
        closedAt: row.closedAt,
        score: input.score,
        resolved: input.resolved,
        comment: input.comment?.trim() || null,
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002")
      throw new HttpError(409, "ALREADY_RATED", "قيّمت هذه المحادثة من قبل.");
    throw error;
  }
  return { conversation: conversationView(party, await conversationFor(party, row.id)) };
}

/** The unread-message mail for this conversation, on or off — for this party only. */
export async function setMuted(party: Party, conversationId: string, muted: boolean) {
  const row = await conversationFor(party, conversationId);
  const db = await dbForStoreWrite(row.storeId);
  await db.conversationParticipant.updateMany({
    where: { conversationId: row.id, ...partyKey(party) },
    data: { mutedUntil: muted ? MUTED_FOR_GOOD : null },
  });
  return { muted };
}

/** Is this party's mail about the conversation silenced? */
export async function isMuted(party: Party, conversation: { id: string; storeId: string }) {
  const db = await dbForStoreWrite(conversation.storeId);
  const row = await db.conversationParticipant.findFirst({
    where: { conversationId: conversation.id, ...partyKey(party) },
    select: { mutedUntil: true },
  });
  return Boolean(row?.mutedUntil && row.mutedUntil > new Date());
}
