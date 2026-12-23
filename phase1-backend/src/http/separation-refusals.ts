/**
 * ق-255 / ق-256 (ADR-007) — what the database's separation rules say to the caller, and ق-420's
 * «nothing new for a deleted account». Each trigger raises a CODIQ_ marker; the error mapping turns
 * it into a 409 with a sentence, never a 500.
 * Written `code, status` side by side so the OpenAPI generator reads each into the catalogue.
 */
type SeparationRefusal = { marker: string; code: string; status: 409; message: string };

export const SEPARATION_REFUSALS: readonly SeparationRefusal[] = [
  {
    marker: "CODIQ_STORE_SEPARATED",
    code: "STORE_SEPARATED_FROM_MARKET",
    status: 409,
    message: "هذا المتجر في بيئة مستقلّة ولا يُدرج في Codiq ماركت.",
  },
  {
    marker: "CODIQ_MERCHANT_CELL_SPLIT",
    code: "MERCHANT_CELL_SPLIT",
    status: 409,
    message: "متاجر هذا التاجر تبقى معاً في بيئته المستقلّة.",
  },
  {
    marker: "CODIQ_MERCHANT_PLACEMENT_SHARED",
    code: "MERCHANT_PLACEMENT_SHARED",
    status: 409,
    message: "التاجر في البيئة المشتركة لا يُسجَّل له مكان؛ المكان لبيئة مستقلّة فقط.",
  },
  {
    marker: "CODIQ_CELL_NOT_ACTIVE",
    code: "DATA_CELL_NOT_ACTIVE",
    status: 409,
    message: "هذه البيئة ليست جاهزة لاستقبال متاجر.",
  },
  {
    marker: "CODIQ_ACCOUNT_ERASED",
    code: "ACCOUNT_ERASED",
    status: 409,
    message: "حُذف هذا الحساب.",
  },
];
