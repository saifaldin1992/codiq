/**
 * ق-554 — which container answers. The containers run in Western Europe (`constraints` in
 * wrangler.jsonc); each is reached through a Durable Object that stays for good wherever its first
 * caller was. The first caller is a deploy's own check, from wherever GitHub runs it, so the place
 * is said here: beside the containers, not an ocean away from them.
 */
const BESIDE_THE_CONTAINERS = { locationHint: "weur" } as const;

type Reached<Stub> = {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId, options: typeof BESIDE_THE_CONTAINERS): Stub;
};

/** Instance number `index`; the cron keeps the first one awake. */
export function instanceOf<Stub>(platform: Reached<Stub>, index = 0): Stub {
  return platform.get(platform.idFromName(`instance-${index}`), BESIDE_THE_CONTAINERS);
}

/** Any one of the `count` instances requests are spread over. */
export const anyInstance = <Stub>(platform: Reached<Stub>, count: number): Stub =>
  instanceOf(platform, Math.floor(Math.random() * count));
