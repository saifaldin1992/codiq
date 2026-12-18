/** Shown the Iraqi way (07…), dialled the E.164 way. */
export function displayPhone(e164: string): string {
  return e164.startsWith("+964") ? `0${e164.slice(4)}` : e164;
}

export function whatsappHref(e164: string): string {
  return `https://wa.me/${e164.replace(/[^0-9]/g, "")}`;
}
