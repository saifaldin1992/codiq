/** ق-316 — a stored DATE travels as `YYYY-MM-DD`: no time, no zone to shift it a day. */
export function birthDateText(value: Date | null) {
  return value ? value.toISOString().slice(0, 10) : null;
}
