/** ق-484 — the messages a screen holds, whichever answer brought them: each once, oldest first. */
type Said = { id: string; createdAt: string; mine: boolean; body: string };

const byTime = (a: Said, b: Said) =>
  a.createdAt === b.createdAt ? (a.id < b.id ? -1 : 1) : a.createdAt < b.createdAt ? -1 : 1;

export function inOrder<M extends Said>(held: M[], incoming: M[]): M[] {
  const byId = new Map(held.map((message) => [message.id, message]));
  incoming.forEach((message) => byId.set(message.id, message));
  return Array.from(byId.values()).sort(byTime);
}

/**
 * Did `body` reach the thread after message `last`? A send whose answer was lost may still have
 * been written: it is looked for before the person is told to write it again.
 */
export function wroteSince(held: Said[], last: string | null, body?: string) {
  const from = held.findIndex((message) => message.id === last) + 1;
  return held.slice(from).some((message) => message.mine && message.body === body);
}
