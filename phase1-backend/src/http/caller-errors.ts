/**
 * What the libraries in front of a route refuse before it runs: a body that is not JSON or is too
 * long, an address or a value that does not decode. Each carries its own 4xx, and that is the
 * answer: the request is wrong and the server is not, so no fault is reported (BE-007).
 *
 * Read by `type` and `status`, never by class: a SyntaxError thrown by a handler of ours carries
 * neither, and stays the 500 it is.
 */
type Refusal = { status: number; error: { code: string; message: string }; mapped: true };

const NOT_JSON: Refusal = {
  status: 400,
  error: { code: "INVALID_JSON_BODY", message: "البيانات المرسلة غير مقروءة." },
  mapped: true,
};
const TOO_LARGE: Refusal = {
  status: 413,
  error: {
    code: "REQUEST_BODY_TOO_LARGE",
    message: "حجم الطلب يتجاوز الحد المسموح (1 ميغابايت).",
  },
  mapped: true,
};
const UNREADABLE: Refusal = {
  status: 400,
  error: {
    code: "MALFORMED_REQUEST",
    message: "في الرابط أو في ما أُرسل معه خطأ. ارجع إلى الصفحة وحاول من جديد.",
  },
  mapped: true,
};

export function callerMistake(error: unknown): Refusal | null {
  const { type, status } = (error ?? {}) as { type?: unknown; status?: unknown };
  if (type === "entity.parse.failed") return NOT_JSON;
  if (type === "entity.too.large") return TOO_LARGE;
  if (error instanceof URIError) return UNREADABLE;
  if (typeof status === "number" && status >= 400 && status < 500) return { ...UNREADABLE, status };
  return null;
}
