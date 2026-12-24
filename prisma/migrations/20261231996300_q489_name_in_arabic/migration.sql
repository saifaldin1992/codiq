SET lock_timeout = '5s';

-- ق-489 — in an Arabic text the platform's name is in Arabic letters: «كودك». Only the name
-- changes, and only in the text that still carries it.
-- rollback: none needed; no column changes, and the version before reads any text.

UPDATE capabilities SET description = replace(description, 'Codiq', 'كودك')
WHERE code = 'data.monthly_report' AND description LIKE '%Codiq%';
