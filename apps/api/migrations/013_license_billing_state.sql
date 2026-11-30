-- Migration 013: Billing state columns on licenses
--
-- last_paid_invoice_id: id of the most recent invoice reported by
--   invoice.paid. Stripe does not guarantee event order, so an
--   invoice.payment_failed for the same invoice can arrive after its
--   invoice.paid; the webhook ignores that late failure.
--
-- Additive only (new nullable columns): code that does not know these
-- columns keeps working, so this can be applied ahead of the deploy.

ALTER TABLE licenses ADD COLUMN last_paid_invoice_id TEXT;
