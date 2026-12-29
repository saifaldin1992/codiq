/**
 * ق-559 — the merchant says what stays. Before the day it is written for it; once things are put
 * away it is done at once. Everything he names has to be his, in a store that stays, and within
 * the plan's room; a branch stays with the categories it is under.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { FIT_KINDS, fitWords } from "../../../../shared/plans/fit.js";
import { planTitle } from "../../../../shared/plans/plan-name.js";
import { LIVE } from "../soft-delete/constants.js";
import { fitToRoom } from "./apply.js";
import { keepChoice } from "./choice.js";
import type { Room } from "./room.js";
import type { Choice } from "./stays.js";
import { any, outcomeOf, planFitView } from "./view.js";
import { LOCALE } from "../../../../shared/text/locale.js";

const digits = (count: number) => count.toLocaleString(LOCALE);
const refusal = (code: string, message: string) => new HttpError(422, code, message);

function assertRoom(choice: Choice, room: Room, planName: string) {
  const over = FIT_KINDS.find((kind) => choice[kind].length > room[kind]);
  if (over)
    throw refusal(
      "PLAN_FIT_TOO_MANY",
      `اخترت ${digits(choice[over].length)}، وفي ${planTitle(planName)}: ${fitWords(room, digits, [over])}.`
    );
}

/** A category under one he left out would not be seen, so he is asked for both. */
async function assertBranchesReach(merchantId: string, chosen: string[]) {
  const his = { id: { in: chosen }, store: { merchantId }, ...LIVE };
  const alone = await dbForPlatformDesk().productCategory.findFirst({
    where: { ...his, parentCategoryId: { not: null, notIn: chosen } },
    select: { name: true, parent: { select: { name: true } } },
  });
  if (alone)
    throw refusal(
      "PLAN_FIT_BRANCH_ALONE",
      `قسم «${alone.name}» داخل «${alone.parent?.name}». اختر القسمين معاً.`
    );
}

export async function chooseWhatStays(merchantId: string, sent: Choice, now = new Date()) {
  const unique = FIT_KINDS.map((kind) => [kind, Array.from(new Set(sent[kind]))]);
  const choice = Object.fromEntries(unique) as Choice;
  const view = await planFitView(merchantId, now);
  if (!view || !(view.day || any(view.hidden)))
    throw new HttpError(409, "PLAN_FIT_NOTHING", "باقتك تتسع لكل ما عندك، فلا شيء تختاره.");
  assertRoom(choice, view.room, view.planName);
  await assertBranchesReach(merchantId, choice.categories);
  const { stays } = await outcomeOf(merchantId, view.room, choice);
  if (FIT_KINDS.some((kind) => choice[kind].some((id) => !stays[kind].includes(id))))
    throw refusal(
      "PLAN_FIT_NOT_THERE",
      "بعض ما اخترته لم يعد موجوداً، أو ليس في متجر من التي تبقى. حدّث الصفحة واختر من جديد."
    );
  if (view.day) await keepChoice(prisma, merchantId, choice);
  else
    await prisma.$transaction((tx) =>
      fitToRoom(tx, merchantId, { room: view.room, chosen: choice, now })
    );
}
