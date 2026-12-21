/**
 * Leave a dashboard. `codiq_session` is HttpOnly, so the page cannot drop it: /auth/logout
 * (the same for every identity, sessions.ts) revokes the row and clears the cookie. It never
 * throws: the caller goes to the login page either way, so a failed call does not strand anyone.
 * D-88: one cookie serves every identity, so this ends whichever session it carries.
 */
export async function signOut(): Promise<void> {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
    });
  } catch {
    /* offline or refused: the caller still leaves */
  }
}
