/**
 * ق-417 — the two mails of a change of sign-in address: `current` is the token mailed to the
 * address the account has, `next` the one mailed to the address it asks for.
 */
export async function emailChangeTokens(prisma, from, to) {
  const { openSecret } = await import("../../src/auth/secret-box.ts");
  const tokenIn = async (recipient) => {
    const mail = await prisma.notificationOutbox.findFirstOrThrow({
      where: { recipient, eventType: "account.email_change" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const link = openSecret("email-change-link", mail.payload.linkSealed);
    return new URL(link).searchParams.get("token");
  };
  return { current: await tokenIn(from), next: await tokenIn(to) };
}

/** Both mailboxes agree; answers the last confirmation. */
export async function confirmBothMailboxes(request, prisma, from, to) {
  const tokens = await emailChangeTokens(prisma, from, to);
  const press = (token) =>
    request("/auth/email-change/confirm", { method: "POST", body: { token } });
  await press(tokens.current);
  return press(tokens.next);
}
