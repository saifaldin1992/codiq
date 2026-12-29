/** ق-570 — what the merchant writes for Meta, and what he reads beside it. */
import { HttpError } from "../../auth/auth.errors.js";
import { sealSecret } from "../../auth/secret-box.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import type { MetaPurchasesInput } from "./schema.js";

const KEY = /^[A-Za-z0-9_|.-]{20,}$/;
const TEST_CODE = /^[A-Za-z0-9]{3,40}$/;

export async function metaPurchasesView(storeId: string) {
  const row = await (
    await dbForStore(storeId)
  ).storeMarketingSettings.findUnique({
    where: { storeId },
    select: { metaKeySealed: true, metaTestCode: true, metaToldAt: true, metaRefusal: true },
  });
  return {
    hasKey: Boolean(row?.metaKeySealed),
    testCode: row?.metaTestCode ?? null,
    toldAt: row?.metaToldAt ?? null,
    refusal: row?.metaRefusal ?? null,
  };
}

/** What Meta answered the key before it is not said of the new one. */
function changeOfKey(key: string | null | undefined) {
  if (key === undefined) return {};
  if (key && !KEY.test(key))
    throw new HttpError(422, "INVALID_META_KEY", "هذا ليس مفتاحاً من Meta. انسخه كاملاً من هناك.");
  const metaKeySealed = key ? sealSecret("meta-purchases-key", key) : null;
  return { metaKeySealed, metaToldAt: null, metaRefusal: null };
}

function changeOfTestCode(testCode: string | null | undefined) {
  if (testCode === undefined) return {};
  if (testCode && !TEST_CODE.test(testCode))
    throw new HttpError(
      422,
      "INVALID_META_TEST_CODE",
      "رمز التجربة أحرف إنجليزية وأرقام فقط، بلا مسافات."
    );
  return { metaTestCode: testCode || null };
}

export async function saveMetaPurchases(storeId: string, input: MetaPurchasesInput) {
  const { metaKey: key, testCode } = input;
  const data = { ...changeOfKey(key), ...changeOfTestCode(testCode) };
  const db = await dbForStoreWrite(storeId);
  await db.storeMarketingSettings.upsert({
    where: { storeId },
    create: { storeId, ...data },
    update: data,
  });
  if (key === undefined) return;
  if (!key) {
    await db.metaPurchase.deleteMany({ where: { storeId } });
    return;
  }
  // What the old key could not tell goes with the new one, at the worker's next turn.
  await db.metaPurchase.updateMany({
    where: { storeId, nextAttemptAt: { not: null } },
    data: { attempts: 0, nextAttemptAt: new Date() },
  });
}
