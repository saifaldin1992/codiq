/** Decision ق-316 — read and write the customer's own birthday, in his own store only. */
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { birthDateText } from "../../services/storefront/birth-date.js";

export async function customerBirthday(storeId: string, customerId: string) {
  const row = await (
    await dbForStore(storeId)
  ).customer.findFirstOrThrow({
    where: { id: customerId, storeId },
    select: { birthDate: true },
  });
  return { birthDate: birthDateText(row.birthDate) };
}

export async function setCustomerBirthday(
  storeId: string,
  customerId: string,
  birthDate: string | null
) {
  await (
    await dbForStoreWrite(storeId)
  ).customer.updateMany({
    where: { id: customerId, storeId },
    data: { birthDate: birthDate ? new Date(`${birthDate}T00:00:00Z`) : null },
  });
  return customerBirthday(storeId, customerId);
}
