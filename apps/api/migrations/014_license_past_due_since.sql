-- Migration 014: When a license entered past_due
--
-- past_due_since: ISO timestamp set when the license moves into past_due,
--   kept while it stays past_due, cleared (NULL) on any other status.
--   License validation stops reporting a past_due license as active
--   7 days after this time. NULL (e.g. past_due before this migration)
--   falls back to the period-end grace rule.
--
-- Additive only (new nullable column): code that does not know this column
-- keeps working, so this can be applied ahead of the deploy.

ALTER TABLE licenses ADD COLUMN past_due_since TEXT;
