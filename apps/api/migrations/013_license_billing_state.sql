-- Migration 013: Billing state columns on licenses
--
-- last_paid_invoice_id: id of the most recent invoice reported by
--   invoice.paid. Stripe does not guarantee event order, so an
--   invoice.payment_failed for the same invoice can arrive after its
--   invoice.paid; the webhook ignores that late failure.
--
-- cancel_at_period_end: Stripe's subscription.cancel_at_period_end, synced
--   from customer.subscription.* events (1 = ends at period end, shown as
--   "Ends <date>" on the dashboard). NULL for non-subscription licenses.
--
-- Additive only (new nullable columns): code that does not know these
-- columns keeps working, so this can be applied ahead of the deploy.

ALTER TABLE licenses ADD COLUMN last_paid_invoice_id TEXT;
ALTER TABLE licenses ADD COLUMN cancel_at_period_end INTEGER;
