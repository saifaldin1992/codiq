-- ق-563 — the platform answers the stores in the order of their plans, and within a plan whoever
-- has waited longest comes first.
--
-- platform_threads
--   waiting_since  the first word of the store that nobody has answered. A second word does not
--                  move it. NULL: nothing of the store's waits.
--
-- rollback: the released code does not read it. A conversation it writes in meanwhile keeps an older
-- moment until the platform's next answer, or none, and then the thread's own opening stands.
SET lock_timeout = '5s';

ALTER TABLE platform_threads ADD COLUMN waiting_since timestamptz(3);

UPDATE platform_threads t
   SET waiting_since = COALESCE(
         (SELECT min(m.created_at) FROM platform_thread_messages m
           WHERE m.thread_id = t.id AND m.author_kind = 'merchant'
             AND m.created_at > COALESCE(
                   (SELECT max(a.created_at) FROM platform_thread_messages a
                     WHERE a.thread_id = t.id AND a.author_kind <> 'merchant'), '-infinity')),
         t.store_last_at)
 WHERE t.status = 'waiting_platform';
