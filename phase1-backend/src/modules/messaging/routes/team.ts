/**
 * Messaging ر-ج — the team rooms and one-to-one lines (ق-265). Every member of the team may use
 * them, whatever his permissions: `requireStoreMember` takes the store from the path and the
 * member from the session (a removed employee is refused on his next request), and
 * `requirePlatformMember` does the same for the platform's owner and staff.
 */
import type { Express, Request } from "express";
import { asyncRoute, requireTrustedWriteOrigin } from "../../../http/shared.js";
import { parseOrThrow } from "../../../http/validate.js";
import { requireStoreMember } from "../../../auth/staff-permissions.js";
import { requirePlatformMember } from "../../../auth/platform-permissions.js";
import { openDirect, teamInbox, teamThread, teamWrite } from "../team.js";
import type { Member, Team } from "../team-roster.js";
import { pageQuerySchema, platformSendSchema, teamDirectSchema } from "../schema.js";

type Seat = { team: Team; me: Member; storeSlug?: string };

const storeSeat = async (request: Request): Promise<Seat> => {
  const { store, actor } = await requireStoreMember(request);
  const me: Member = { kind: actor.kind, id: actor.id };
  return { team: { scope: "store", storeId: store.id }, me, storeSlug: store.slug };
};
const platformSeat = async (request: Request): Promise<Seat> => ({
  team: { scope: "platform" },
  me: await requirePlatformMember(request),
});

const inbox = async ({ team, me, storeSlug }: Seat) => ({
  ...(storeSlug ? { storeSlug } : {}),
  ...(await teamInbox(team, me)),
});
const page = ({ team, me }: Seat, request: Request) =>
  teamThread(
    team,
    me,
    request.params.threadId,
    parseOrThrow(pageQuerySchema, request.query).cursor
  );
const send = ({ team, me }: Seat, request: Request) =>
  teamWrite(
    team,
    me,
    request.params.threadId,
    parseOrThrow(platformSendSchema, request.body ?? {}).body
  );
const direct = ({ team, me }: Seat, request: Request) =>
  openDirect(team, me, parseOrThrow(teamDirectSchema, request.body ?? {}).to);

function registerStoreTeam(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/team-messages",
    asyncRoute(async (request, response) => {
      response.status(200).json(await inbox(await storeSeat(request)));
    })
  );
  // Before `/:threadId`, so «direct» is never read as a thread id.
  app.post(
    "/merchant/stores/:storeSlug/team-messages/direct",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      response.status(200).json(await direct(await storeSeat(request), request));
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/team-messages/:threadId",
    asyncRoute(async (request, response) => {
      response.status(200).json(await page(await storeSeat(request), request));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/team-messages/:threadId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      response.status(201).json(await send(await storeSeat(request), request));
    })
  );
}

function registerPlatformTeam(app: Express) {
  app.get(
    "/platform/team-messages",
    asyncRoute(async (request, response) => {
      response.status(200).json(await inbox(await platformSeat(request)));
    })
  );
  app.post(
    "/platform/team-messages/direct",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      response.status(200).json(await direct(await platformSeat(request), request));
    })
  );
  app.get(
    "/platform/team-messages/:threadId",
    asyncRoute(async (request, response) => {
      response.status(200).json(await page(await platformSeat(request), request));
    })
  );
  app.post(
    "/platform/team-messages/:threadId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      response.status(201).json(await send(await platformSeat(request), request));
    })
  );
}

export function registerTeamMessageRoutes(app: Express) {
  registerStoreTeam(app);
  registerPlatformTeam(app);
}
