/**
 * Messaging — ONE DOOR (spec §٤, ق-262). Every read and write of a conversation goes through
 * `conversationFor` in modules/messaging/access.ts, which answers «is this party a live member of
 * this conversation?» — the same question for every channel. Code elsewhere that queries the
 * messaging tables directly would bypass it: a store's report, a search, an export reading another
 * store's messages, or anyone's.
 *
 * So the messaging tables are named only inside modules/messaging/. A feature elsewhere that needs
 * them calls the module.
 *
 *   node phase1-backend/tests/messaging-door.guard.mjs
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = "phase1-backend/src";
const DOOR = join(ROOT, "modules", "messaging");
const NAMES = [
  "conversationMessage",
  "conversationParticipant",
  "conversationRating",
  "conversationReport",
  "storeSavedReply",
  "platformThread",
  "platformThreadMessage",
  "platformBroadcast",
  "platformBroadcastRecipient",
  "teamThread",
  "teamMessage",
  "teamRead",
  "conversation_messages",
  "conversation_participants",
  "conversation_ratings",
  "store_saved_replies",
  "conversation_reports",
  "platform_threads",
  "platform_thread_messages",
  "platform_broadcasts",
  "platform_broadcast_recipients",
  "team_threads",
  "team_messages",
  "team_reads",
  "assistantModelCall",
  "assistant_model_calls",
];
/** `prisma.conversation.` / `tx.conversation.` — the table itself, not the word. */
const conversationModel = /\.conversation\.(find|create|update|delete|upsert|count|aggregate|group)/;
const conversationsTable = /\b(FROM|JOIN|INTO|UPDATE)\s+conversations\b/i;

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith(".ts") ? [path] : [];
  });

export function findBypasses(files = walk(ROOT)) {
  const found = [];
  for (const file of files) {
    if (file.startsWith(DOOR)) continue;
    const text = readFileSync(file, "utf8");
    const names = NAMES.filter((name) => text.includes(name));
    if (conversationModel.test(text)) names.push("conversation");
    if (conversationsTable.test(text)) names.push("conversations");
    if (names.length) found.push(`${file}: ${names.join(", ")}`);
  }
  return found;
}

// The guard itself: a file outside the module that reads the messages is caught.
assert.ok(conversationModel.test("await prisma.conversation.findMany({"), "the model is seen");
assert.ok(conversationsTable.test("SELECT 1 FROM conversations c"), "the table is seen");
assert.equal(conversationModel.test("const conversation = row.conversation;"), false);

const bypasses = findBypasses();
assert.deepEqual(
  bypasses,
  [],
  "the messaging tables are read and written only inside modules/messaging/ (spec §٤: one door)"
);
console.log(JSON.stringify({ suite: "messaging-door", status: "passed" }));
