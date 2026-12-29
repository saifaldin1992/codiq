/**
 * ق-574 — calls for the scheduled jobs once, as Cloudflare's clock does. For a server on this
 * machine, where there is no clock: a deployed one is called by its own.
 *
 * Run: pnpm jobs:tick [http://localhost:3000], with the server's SESSION_JWT_SECRET.
 */
import { tickRequest } from "../deploy/cloudflare/src/clock.js";

const base = process.argv[2] ?? "http://localhost:3000";
const secret = process.env.SESSION_JWT_SECRET;
if (!secret) throw new Error("SESSION_JWT_SECRET is not set: the call is signed with it.");
const call = await tickRequest(Date.now(), secret);
const answer = await fetch(new Request(new URL("/api/jobs/tick", base), call));
console.log(answer.status === 202 ? "The jobs were called for." : `Not started: ${answer.status}`);
process.exitCode = answer.status === 202 ? 0 : 1;
