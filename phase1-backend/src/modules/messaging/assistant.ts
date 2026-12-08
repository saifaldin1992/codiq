/**
 * The rules assistant (owner's decision ق-262, spec §٣-أ): buttons, a handful of Arabic and Iraqi
 * keywords, and the help articles. It says nothing that is not written down, never promises a date
 * or a refund, and never passes for a person: its first line says what it is.
 *
 * It hands the conversation to the store when asked, or after two questions it could not answer.
 *
 * ر-د (ق-266): where the owner has set a key, a language model reads the free sentence first and
 * only CHOOSES one of these same answers (`assistant-model.ts`); the rules answer when it is off.
 */
import type { AssistantAction } from "./schema.js";
import {
  articleAnswers,
  cancelHelp,
  deliveryHelp,
  myOrders,
  problemHelp,
  type Draft,
  type Scope,
} from "./assistant-cards.js";
import { modelChoice, type ModelChoice } from "./assistant-model.js";

export type { Draft, Scope };

export const ACTION_LABELS: Record<AssistantAction, string> = {
  orders: "طلباتي",
  cancel: "إلغاء طلب",
  problem: "مشكلة في طلب",
  delivery: "التوصيل وأجوره",
  human: "أكلّم موظف المتجر",
};

const buttons = (): Draft["card"] => ({
  type: "quick_replies",
  options: (Object.keys(ACTION_LABELS) as AssistantAction[]).map((action) => ({
    action,
    label: ACTION_LABELS[action],
  })),
});

export function greeting(storeName: string): Draft {
  return {
    kind: "card",
    body:
      `أهلاً بك في ${storeName}. أنا المساعد الآليّ للمتجر — لست موظفاً. ` +
      "اختر ما تريد، أو اكتب سؤالك:",
    card: buttons(),
  };
}

/** Diacritics, tatweel and the letters people write interchangeably, folded away. */
function fold(text: string) {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");
}

// Checked in this order: «اريد الغي الطلب» is a cancellation, not a question about an order.
const INTENTS: readonly [AssistantAction, readonly string[]][] = [
  ["human", ["موظف", "شخص", "انسان", "بشري", "اكلم", "احجي ويا", "خدمه العملاء"]],
  ["cancel", ["الغي", "الغاء", "لغي", "كنسل", "cancel", "ابطل"]],
  ["problem", ["خربان", "مكسور", "تالف", "ناقص", "غلط", "مشكله", "معطوب", "عطلان", "ما يشتغل"]],
  ["delivery", ["توصيل", "اجور", "اجره", "شحن"]],
  ["orders", ["طلبي", "طلباتي", "وين", "تتبع", "طلب", "طلبيه"]],
];

function intentOf(text: string): AssistantAction | null {
  const folded = fold(text);
  for (const [action, words] of INTENTS)
    if (words.some((word) => folded.includes(fold(word)))) return action;
  return null;
}

type AssistantTurn = {
  drafts: Draft[];
  /** The assistant steps back: the store answers from now on. */
  handOver: boolean;
  misses: number;
};

const HANDOVER: Draft = {
  kind: "text",
  body: "حوّلتك إلى المتجر. سيردّ عليك أحد موظفيه هنا في هذه المحادثة، وتصلك رسالة بالبريد حين يردّ.",
};

/** The model's choice where it is on; the keywords otherwise. Buttons never reach the model. */
async function understand(
  scope: Scope,
  input: { action?: AssistantAction; body?: string },
  conversationId: string | undefined
): Promise<{ action: AssistantAction | null; query: string | null }> {
  if (input.action) return { action: input.action, query: null };
  const body = input.body ?? "";
  const chosen: ModelChoice | null = conversationId
    ? await modelChoice({ conversationId, storeId: scope.storeId }, body)
    : null;
  if (!chosen) return { action: intentOf(body), query: null };
  if (chosen.route === "articles") return { action: null, query: chosen.query || body };
  if (chosen.route === "unclear") return { action: null, query: null };
  return { action: chosen.route, query: null };
}

const MISSED = (): Draft => ({
  kind: "card",
  body: "لم أجد جواباً لسؤالك. اختر من الأزرار، أو أعد صياغته:",
  card: buttons(),
});

/** One turn: the shopper pressed a button or wrote something; the assistant answers. */
export async function assistantTurn(
  scope: Scope,
  input: { action?: AssistantAction; body?: string },
  misses: number,
  conversationId?: string
): Promise<AssistantTurn> {
  const { action, query } = await understand(scope, input, conversationId);
  if (action === "human") return { drafts: [HANDOVER], handOver: true, misses: 0 };
  if (action) {
    const drafts =
      action === "orders"
        ? await myOrders(scope)
        : action === "cancel"
          ? await cancelHelp(scope)
          : action === "problem"
            ? await problemHelp(scope)
            : await deliveryHelp(scope);
    return { drafts, handOver: false, misses: 0 };
  }
  const answers =
    (query && (await articleAnswers(query))) || (await articleAnswers(input.body ?? ""));
  if (answers) return { drafts: [answers], handOver: false, misses: 0 };
  if (misses + 1 >= 2) return { drafts: [HANDOVER], handOver: true, misses: 0 };
  return { drafts: [MISSED()], handOver: false, misses: misses + 1 };
}
