import type {
  Fingerprint,
  FingerprintType,
  LicenseDetails,
  MachineInfo,
} from '@/types/license';

/**
 * View helpers over the real /v1/me/license and /v1/me/machines contracts.
 * All helpers are defensive against missing nested objects (older cached
 * responses) — display code must never crash on a partial payload.
 */

/**
 * Offline grace period in days — server-issued entitlement
 * (features.offline_grace_days). Fails closed to 0 (must be online).
 */
export function graceDays(license: LicenseDetails): number {
  return license.features?.offline_grace_days ?? 0;
}

/**
 * Active device count — server-authoritative usage.machines_active
 * (same source the API enforces limits against).
 */
export function activeDeviceCount(license: LicenseDetails): number {
  return license.usage?.machines_active ?? 0;
}

/**
 * Expiry display for the license card.
 * - Subscription (has_payment_method, i.e. a Stripe subscription is attached):
 *   the current period end — "Renews" while active, "Ends" once canceled,
 *   past_due, or active but set to cancel at period end (how long the
 *   payment still covers). null when no period end is
 *   recorded or the license is expired/revoked.
 * - Lifetime / community: null → render "Never".
 */
export function expiresAt(
  license: LicenseDetails
): { label: 'Renews' | 'Ends'; date: string } | null {
  const date = license.subscription?.current_period_end;
  if (!license.subscription?.has_payment_method || !date) return null;
  if (license.status === 'active') {
    return { label: license.subscription.cancel_at_period_end ? 'Ends' : 'Renews', date };
  }
  if (license.status === 'canceled' || license.status === 'past_due') {
    return { label: 'Ends', date };
  }
  return null;
}

/**
 * Substitute the `{{LICENSE_KEY}}` placeholder in a copyable CLI command
 * template with the real key once it's known, falling back to a visibly
 * fake placeholder beforehand. Used by the checkout success page's
 * "Activate your license" step (`replimap license activate {{LICENSE_KEY}}`)
 * so the copy button gives users a runnable command, not a literal
 * `<YOUR-LICENSE-KEY>` string, once the license has been issued.
 */
export function resolveCommandTemplate(
  template: string,
  licenseKey: string | null
): string {
  return template.replace('{{LICENSE_KEY}}', licenseKey ?? '<YOUR-LICENSE-KEY>');
}

const FINGERPRINT_TYPES: readonly FingerprintType[] = [
  'machine',
  'ci',
  'container',
];

function coerceFingerprintType(value: string): FingerprintType {
  return (FINGERPRINT_TYPES as readonly string[]).includes(value)
    ? (value as FingerprintType)
    : 'machine';
}

/**
 * Adapt /v1/me/machines rows to the Fingerprint shape the device-list UI
 * renders. Only active devices are listed; the full machine_id is preserved
 * as `fingerprint` because the Remove flow (deactivate) requires it.
 */
export function machinesToFingerprints(
  machines: MachineInfo[] | undefined
): Fingerprint[] {
  return (machines ?? [])
    .filter((m) => m.is_active)
    .map((m) => ({
      fingerprint: m.machine_id,
      type: coerceFingerprintType(m.fingerprint_type),
      last_seen: m.last_seen_at,
      ci_provider: m.ci_provider,
      ci_repo: m.ci_repo,
      container_type: m.container_type,
    }));
}
