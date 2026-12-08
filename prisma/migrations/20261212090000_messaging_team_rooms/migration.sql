-- Messaging slice ر-ج — the teams (spec §٢ channels 3 and 4).
--
--   * Each STORE has one team room — its owner and every live member of its staff — and any
--     two of them may write one-to-one. A merchant with two stores has two rooms (ق-262).
--   * The PLATFORM has one team room — its owner and its staff — and the same one-to-one lines.
--   * Nobody is stored as a member. Who may read a room is asked of the live membership on
--     every request (the store's owner, an active staff membership, an active platform staff
--     row): a removed employee is out at once, and what he wrote stays, under his name.
--
-- Separate tables, as in ر-ب: the customer inbox reads `conversations` by store, and no team
-- line may ever be one forgotten filter away from a customer's list.

CREATE TABLE team_threads (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope           text NOT NULL,
  store_id        uuid REFERENCES stores (id) ON DELETE CASCADE,
  kind            text NOT NULL,
  -- A one-to-one line: the two members, in a fixed order so one pair has one line.
  a_kind          text,
  a_id            uuid,
  b_kind          text,
  b_id            uuid,
  last_message_at timestamptz(6) NOT NULL DEFAULT now(),
  created_at      timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT team_threads_scope CHECK (scope IN ('store', 'platform')),
  CONSTRAINT team_threads_store_scope CHECK ((scope = 'store') = (store_id IS NOT NULL)),
  CONSTRAINT team_threads_kind CHECK (kind IN ('room', 'direct')),
  CONSTRAINT team_threads_pair CHECK (
    (kind = 'room' AND num_nonnulls(a_kind, a_id, b_kind, b_id) = 0)
    OR (kind = 'direct' AND num_nonnulls(a_kind, a_id, b_kind, b_id) = 4
        AND (a_kind || ':' || a_id::text) COLLATE "C" < (b_kind || ':' || b_id::text))
  ),
  CONSTRAINT team_threads_member_kinds CHECK (
    kind = 'room'
    OR (scope = 'store' AND a_kind IN ('merchant', 'staff') AND b_kind IN ('merchant', 'staff'))
    OR (scope = 'platform' AND a_kind IN ('platform_owner', 'platform_staff')
        AND b_kind IN ('platform_owner', 'platform_staff'))
  ),
  CONSTRAINT team_threads_id_scope UNIQUE (id, scope),
  CONSTRAINT team_threads_id_store UNIQUE (id, store_id)
);
-- One room per store, one for the platform; one line per pair. (Prisma cannot express these.)
CREATE UNIQUE INDEX team_threads_one_room ON team_threads (scope, store_id)
  NULLS NOT DISTINCT WHERE kind = 'room';
CREATE UNIQUE INDEX team_threads_one_pair ON team_threads (scope, store_id, a_kind, a_id, b_kind, b_id)
  NULLS NOT DISTINCT WHERE kind = 'direct';
CREATE INDEX team_threads_store_idx ON team_threads (store_id, last_message_at DESC);

CREATE TABLE team_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id   uuid NOT NULL,
  scope       text NOT NULL,
  store_id    uuid,
  author_kind text NOT NULL,
  author_id   uuid NOT NULL,
  body        text NOT NULL,
  created_at  timestamptz(6) NOT NULL DEFAULT now(),
  -- The scope and the store are the thread's: a store's line cannot carry another store's id.
  CONSTRAINT team_messages_thread_scope FOREIGN KEY (thread_id, scope)
    REFERENCES team_threads (id, scope) ON DELETE CASCADE,
  CONSTRAINT team_messages_thread_store FOREIGN KEY (thread_id, store_id)
    REFERENCES team_threads (id, store_id) ON DELETE CASCADE,
  CONSTRAINT team_messages_store_scope CHECK ((scope = 'store') = (store_id IS NOT NULL)),
  CONSTRAINT team_messages_author
    CHECK (author_kind IN ('merchant', 'staff', 'platform_owner', 'platform_staff')),
  CONSTRAINT team_messages_body CHECK (char_length(body) BETWEEN 1 AND 4000)
);
CREATE INDEX team_messages_thread_idx ON team_messages (thread_id, created_at DESC, id DESC);
CREATE INDEX team_messages_thread_scope_idx ON team_messages (thread_id, scope);
CREATE INDEX team_messages_thread_store_idx ON team_messages (thread_id, store_id);

-- What each member has read, per line. A removed member's row stays; it opens nothing.
CREATE TABLE team_reads (
  thread_id   uuid NOT NULL REFERENCES team_threads (id) ON DELETE CASCADE,
  member_kind text NOT NULL,
  member_id   uuid NOT NULL,
  read_at     timestamptz(6) NOT NULL,
  PRIMARY KEY (thread_id, member_kind, member_id)
);
