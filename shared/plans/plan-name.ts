/**
 * ق-558 — a plan's name inside a sentence: «باقة 45» stands as it is, «المخصصة» is «الباقة
 * المخصصة», and any other name is «باقة» and the name.
 */
export function planTitle(name: string) {
  const plain = name.trim();
  if (plain.startsWith("باقة")) return plain;
  return plain.startsWith("ال") && plain.endsWith("ة") ? `الباقة ${plain}` : `باقة ${plain}`;
}
