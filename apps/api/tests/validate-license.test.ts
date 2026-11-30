/**
 * Tests for POST /v1/license/validate
 *
 * This is the HOT PATH - called on every CLI run
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleValidateLicense } from '../src/handlers/validate-license';
import {
  createMockEnv,
  createRequest,
  parseResponse,
  generateMachineId,
  mockLicense,
  TEST_LICENSE_SIGNING_PUBLIC_KEY_PEM,
} from './helpers';
import type { Env } from '../src/types';
import type { ValidateLicenseResponse, ErrorResponse } from '../src/types/api';
import * as db from '../src/lib/db';

// Mock the db module
vi.mock('../src/lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/lib/db')>();
  return {
    ...original,
    getLicenseForValidation: vi.fn(),
    getActiveDeviceCount: vi.fn().mockResolvedValue(1),
    getNewDeviceCount: vi.fn().mockResolvedValue(0),
    getActiveCIDeviceCount: vi.fn().mockResolvedValue(0),
    updateMachineLastSeen: vi.fn().mockResolvedValue(undefined),
    registerMachine: vi.fn().mockResolvedValue('registered'),
    recordMachineChange: vi.fn().mockResolvedValue(undefined),
    logUsage: vi.fn().mockResolvedValue(undefined),
    getMonthlyUsageCount: vi.fn().mockResolvedValue(0),
    getActiveMachines: vi.fn().mockResolvedValue([]),
  };
});

// ============================================================================
// License Blob Verification Helpers (contract §1/§4 — base64url + SPKI PEM)
// ============================================================================

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/').padEnd(
    str.length + ((4 - (str.length % 4)) % 4),
    '='
  );
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function importSpkiPem(pem: string): Promise<CryptoKey> {
  const body = pem.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
  const binary = atob(body);
  const der = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) der[i] = binary.charCodeAt(i);
  return crypto.subtle.importKey('spki', der, { name: 'Ed25519' }, false, ['verify']);
}

describe('POST /v1/license/validate', () => {
  let env: Env;

  beforeEach(() => {
    vi.clearAllMocks();
    env = createMockEnv();
  });

  describe('request validation', () => {
    it('should reject invalid JSON body', async () => {
      const request = new Request('https://api.replimap.com/v1/license/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'not json',
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ErrorResponse>(response);

      expect(response.status).toBe(400);
      expect(data.error_code).toBe('INVALID_REQUEST');
    });

    it('should reject missing license_key', async () => {
      const request = createRequest('POST', '/v1/license/validate', {
        machine_id: generateMachineId(),
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ErrorResponse>(response);

      expect(response.status).toBe(400);
      expect(data.error_code).toBe('INVALID_REQUEST');
      expect(data.message).toContain('license_key');
    });

    it('should reject missing machine_id', async () => {
      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-TEST-1234-5678-ABCD',
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ErrorResponse>(response);

      expect(response.status).toBe(400);
      expect(data.error_code).toBe('INVALID_REQUEST');
      expect(data.message).toContain('machine_id');
    });

    it('should reject invalid license key format', async () => {
      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'INVALID-KEY',
        machine_id: generateMachineId(),
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ErrorResponse>(response);

      expect(response.status).toBe(400);
      expect(data.error_code).toBe('INVALID_REQUEST');
      expect(data.message).toContain('license');
    });

    it('should reject invalid machine ID format', async () => {
      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-TEST-1234-5678-ABCD',
        machine_id: 'invalid-machine-id',
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ErrorResponse>(response);

      expect(response.status).toBe(400);
      expect(data.error_code).toBe('INVALID_REQUEST');
      expect(data.message).toContain('machine');
    });
  });

  describe('license lookup', () => {
    it('should return 404 for non-existent license', async () => {
      // Mock returns null for non-existent license
      vi.mocked(db.getLicenseForValidation).mockResolvedValue(null);

      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-XXXX-XXXX-XXXX-XXXX',
        machine_id: generateMachineId(),
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ErrorResponse>(response);

      expect(response.status).toBe(404);
      expect(data.error_code).toBe('LICENSE_NOT_FOUND');
    });
  });

  describe('response format', () => {
    it('should include all required fields in success response', async () => {
      // Mock license data
      vi.mocked(db.getLicenseForValidation).mockResolvedValue({
        license_id: mockLicense.id,
        license_key: mockLicense.license_key,
        plan: 'pro',
        status: 'active',
        current_period_end: mockLicense.current_period_end,
        machine_is_active: 1,
        machine_last_seen: new Date().toISOString(),
        active_machines: 1,
        monthly_changes: 0,
        active_aws_accounts: 1,
      });

      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-TEST-1234-5678-ABCD',
        machine_id: generateMachineId(),
        cli_version: '1.0.0',
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ValidateLicenseResponse>(response);

      expect(response.status).toBe(200);
      expect(data.valid).toBe(true);
      expect(data.plan).toBe('pro');
      expect(data.status).toBe('active');
      expect(data.features).toBeDefined();
      expect(data.features.resources_per_scan).toBe(-1); // unlimited for pro (v4.0)
      expect(data.features.machines).toBe(2); // v4.0 pro plan has 2 machines
      expect(data.usage).toBeDefined();
      expect(data.cache_until).toBeDefined();
      expect(data.cli_version).toBeDefined();
      expect(data.cli_version?.status).toBe('ok');
    });

    it('should include a contract-compliant license_blob when LICENSE_SIGNING_KEY is configured', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue({
        license_id: mockLicense.id,
        license_key: mockLicense.license_key,
        plan: 'pro',
        status: 'active',
        current_period_end: mockLicense.current_period_end,
        machine_is_active: 1,
        machine_last_seen: new Date().toISOString(),
        active_machines: 1,
        monthly_changes: 0,
        active_aws_accounts: 1,
      });

      const machineId = generateMachineId();
      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-TEST-1234-5678-ABCD',
        machine_id: machineId,
        cli_version: '1.0.0',
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ValidateLicenseResponse>(response);

      // Existing fields untouched by the addition of license_blob.
      expect(response.status).toBe(200);
      expect(data.valid).toBe(true);
      expect(data.plan).toBe('pro');
      expect(data.status).toBe('active');
      expect(data.features.machines).toBe(2);

      // license_blob: two unpadded base64url segments.
      expect(typeof data.license_blob).toBe('string');
      const parts = (data.license_blob as string).split('.');
      expect(parts).toHaveLength(2);
      for (const part of parts) {
        expect(part).toMatch(/^[A-Za-z0-9_-]+$/);
      }

      // Signature verifies against the matching test public key, and the
      // decoded payload matches contract §2 semantics.
      const [payloadB64, sigB64] = parts;
      const payloadBytes = base64UrlDecode(payloadB64);
      const publicKey = await importSpkiPem(TEST_LICENSE_SIGNING_PUBLIC_KEY_PEM);
      const isValid = await crypto.subtle.verify(
        'Ed25519',
        publicKey,
        base64UrlDecode(sigB64),
        payloadBytes
      );
      expect(isValid).toBe(true);

      const decoded = JSON.parse(new TextDecoder().decode(payloadBytes));
      expect(decoded.v).toBe(1);
      expect(decoded.lic).toBe('RM-TEST-1234-5678-ABCD');
      expect(decoded.plan).toBe('pro');
      expect(decoded.machine_id).toBe(machineId.toLowerCase());
      expect(decoded.kid).toBe('key-test-mono'); // env.LICENSE_SIGNING_KID from createMockEnv
      // exp = DB current_period_end + pro's offline_grace_days (7 days),
      // per contract §11 adjudication D.
      const expectedExp =
        Math.floor(new Date(mockLicense.current_period_end).getTime() / 1000) + 7 * 86400;
      expect(decoded.exp).toBe(expectedExp);
    });

    it('should omit license_blob and return 200 (fail-open) when LICENSE_SIGNING_KEY is not configured', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue({
        license_id: mockLicense.id,
        license_key: mockLicense.license_key,
        plan: 'pro',
        status: 'active',
        current_period_end: mockLicense.current_period_end,
        machine_is_active: 1,
        machine_last_seen: new Date().toISOString(),
        active_machines: 1,
        monthly_changes: 0,
        active_aws_accounts: 1,
      });

      const envWithoutSigningKey = createMockEnv({ LICENSE_SIGNING_KEY: undefined });
      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-TEST-1234-5678-ABCD',
        machine_id: generateMachineId(),
        cli_version: '1.0.0',
      });

      const response = await handleValidateLicense(request, envWithoutSigningKey, '1.2.3.4');
      const data = await parseResponse<ValidateLicenseResponse>(response);

      // Never 500s the hot path — old-client-shaped response, just no blob.
      expect(response.status).toBe(200);
      expect(data.valid).toBe(true);
      expect(data.plan).toBe('pro');
      expect(data.status).toBe('active');
      expect(data.features).toBeDefined();
      expect(data.license_blob).toBeUndefined();
    });
  });

  // ==========================================================================
  // Snapshot lock: `features` (numeric limits, from lib/constants.ts) and
  // `limits` (extended limits, from features.ts) per plan. This response is
  // assembled from two independently-defined PLAN_FEATURES/PLAN_LIMITS
  // sources (2026-08 hardening); these literal expectations must NOT move
  // when that duplication is consolidated — only the internal source of
  // truth may change.
  // ==========================================================================
  describe('per-plan features/limits snapshot (source-of-truth consolidation guard)', () => {
    const PLAN_EXPECTATIONS: Array<{
      plan: 'community' | 'pro' | 'team' | 'sovereign';
      features: {
        resources_per_scan: number;
        scans_per_month: number;
        aws_accounts: number;
        machines: number;
        export_formats: string[];
      };
      offline_grace_days: number;
    }> = [
      {
        plan: 'community',
        features: {
          resources_per_scan: -1,
          scans_per_month: -1,
          aws_accounts: 1,
          machines: 1,
          export_formats: ['json'],
        },
        offline_grace_days: 0,
      },
      {
        plan: 'pro',
        features: {
          resources_per_scan: -1,
          scans_per_month: -1,
          aws_accounts: -1, // unlimited (fair use), per public pricing
          machines: 2,
          export_formats: ['json', 'terraform', 'csv', 'html', 'markdown'],
        },
        offline_grace_days: 7,
      },
      {
        plan: 'team',
        features: {
          resources_per_scan: -1,
          scans_per_month: -1,
          aws_accounts: -1, // unlimited (fair use), per public pricing
          machines: 10,
          export_formats: ['json', 'terraform', 'csv', 'html', 'markdown', 'pdf'],
        },
        offline_grace_days: 14,
      },
      {
        plan: 'sovereign',
        features: {
          resources_per_scan: -1,
          scans_per_month: -1,
          aws_accounts: -1,
          machines: -1,
          export_formats: ['json', 'terraform', 'csv', 'html', 'markdown', 'pdf'],
        },
        offline_grace_days: 30,
      },
    ];

    for (const { plan, features, offline_grace_days } of PLAN_EXPECTATIONS) {
      it(`locks the ${plan} plan's features + limits.offline_grace_days`, async () => {
        vi.mocked(db.getLicenseForValidation).mockResolvedValue({
          license_id: mockLicense.id,
          license_key: mockLicense.license_key,
          plan,
          status: 'active',
          current_period_end: mockLicense.current_period_end,
          machine_is_active: 1,
          machine_last_seen: new Date().toISOString(),
          active_machines: 1,
          monthly_changes: 0,
          active_aws_accounts: 1,
        });

        const request = createRequest('POST', '/v1/license/validate', {
          license_key: 'RM-TEST-1234-5678-ABCD',
          machine_id: generateMachineId(),
          cli_version: '1.0.0',
        });

        const response = await handleValidateLicense(request, env, '1.2.3.4');
        const data = await parseResponse<ValidateLicenseResponse>(response);

        expect(response.status).toBe(200);
        expect(data.features).toEqual(features);
        expect(data.limits?.offline_grace_days).toBe(offline_grace_days);
        expect(data.usage.aws_accounts_limit).toBe(features.aws_accounts);
      });
    }
  });

  describe('CLI version check', () => {
    it('should return ok for current version', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue({
        license_id: mockLicense.id,
        license_key: mockLicense.license_key,
        plan: 'pro',
        status: 'active',
        current_period_end: mockLicense.current_period_end,
        machine_is_active: 1,
        machine_last_seen: new Date().toISOString(),
        active_machines: 1,
        monthly_changes: 0,
        active_aws_accounts: 0,
      });

      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-TEST-1234-5678-ABCD',
        machine_id: generateMachineId(),
        cli_version: '1.0.0',
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ValidateLicenseResponse>(response);

      expect(data.cli_version?.status).toBe('ok');
    });

    it('should return deprecated for old versions', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue({
        license_id: mockLicense.id,
        license_key: mockLicense.license_key,
        plan: 'pro',
        status: 'active',
        current_period_end: mockLicense.current_period_end,
        machine_is_active: 1,
        machine_last_seen: new Date().toISOString(),
        active_machines: 1,
        monthly_changes: 0,
        active_aws_accounts: 0,
      });

      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-TEST-1234-5678-ABCD',
        machine_id: generateMachineId(),
        cli_version: '0.9.0', // deprecated version
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ValidateLicenseResponse>(response);

      expect(data.cli_version?.status).toBe('deprecated');
      expect(data.cli_version?.message).toBeDefined();
    });

    it('should return unsupported for very old versions', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue({
        license_id: mockLicense.id,
        license_key: mockLicense.license_key,
        plan: 'pro',
        status: 'active',
        current_period_end: mockLicense.current_period_end,
        machine_is_active: 1,
        machine_last_seen: new Date().toISOString(),
        active_machines: 1,
        monthly_changes: 0,
        active_aws_accounts: 0,
      });

      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-TEST-1234-5678-ABCD',
        machine_id: generateMachineId(),
        cli_version: '0.1.0', // unsupported version
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ValidateLicenseResponse>(response);

      expect(data.cli_version?.status).toBe('unsupported');
    });
  });

  describe('machine re-activation respects the device limit', () => {
    function inactiveMachineLicense(activeMachines: number) {
      return {
        license_id: mockLicense.id,
        license_key: mockLicense.license_key,
        plan: 'pro',
        status: 'active',
        current_period_end: mockLicense.current_period_end,
        machine_is_active: 0, // known machine, previously deactivated
        machine_last_seen: null,
        active_machines: activeMachines,
        monthly_changes: 0,
        active_aws_accounts: 0,
      };
    }

    it('rejects re-activating a third machine on Pro with 2 active', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue(inactiveMachineLicense(2));
      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-TEST-1234-5678-ABCD',
        machine_id: generateMachineId(),
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');
      const data = await parseResponse<ErrorResponse>(response);

      expect(response.status).toBe(403);
      expect(data.error_code).toBe('MACHINE_LIMIT_EXCEEDED');
      expect(db.recordMachineChange).not.toHaveBeenCalled();
    });

    it('still re-activates when under the limit', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue(inactiveMachineLicense(1));
      const request = createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-TEST-1234-5678-ABCD',
        machine_id: generateMachineId(),
      });

      const response = await handleValidateLicense(request, env, '1.2.3.4');

      expect(response.status).toBe(200);
      expect(db.recordMachineChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('past_due grace period', () => {
    const DAY = 86_400_000;
    function pastDueLicense(periodEndOffsetMs: number, pastDueSinceOffsetMs?: number) {
      return {
        license_id: mockLicense.id,
        license_key: mockLicense.license_key,
        plan: 'pro',
        status: 'past_due',
        current_period_end: new Date(Date.now() + periodEndOffsetMs).toISOString(),
        past_due_since:
          pastDueSinceOffsetMs === undefined ? null : new Date(Date.now() + pastDueSinceOffsetMs).toISOString(),
        machine_is_active: 1,
        machine_last_seen: new Date().toISOString(),
        active_machines: 1,
        monthly_changes: 0,
        active_aws_accounts: 0,
      };
    }
    const validate = () =>
      handleValidateLicense(
        createRequest('POST', '/v1/license/validate', {
          license_key: 'RM-TEST-1234-5678-ABCD',
          machine_id: generateMachineId(),
        }),
        env,
        '1.2.3.4'
      );

    it('allows past_due within 7 days after the period end', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue(pastDueLicense(-3 * DAY));
      const response = await validate();
      const data = await parseResponse<ValidateLicenseResponse>(response);
      expect(response.status).toBe(200);
      expect(data.status).toBe('past_due');
    });

    it('rejects past_due more than 7 days after the period end', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue(pastDueLicense(-8 * DAY));
      const response = await validate();
      const data = await parseResponse<ErrorResponse>(response);
      expect(response.status).toBe(403);
      expect(data.error_code).toBe('LICENSE_PAST_DUE');
    });

    it('rejects past_due entered more than 7 days ago even when the period end is far off', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue(pastDueLicense(25 * DAY, -8 * DAY));
      const response = await validate();
      const data = await parseResponse<ErrorResponse>(response);
      expect(response.status).toBe(403);
      expect(data.error_code).toBe('LICENSE_PAST_DUE');
    });

    it('allows past_due entered less than 7 days ago', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue(pastDueLicense(25 * DAY, -6 * DAY));
      const response = await validate();
      expect(response.status).toBe(200);
      expect((await parseResponse<ValidateLicenseResponse>(response)).status).toBe('past_due');
    });
  });

  describe('background writes use ctx.waitUntil', () => {
    function staleActiveMachine() {
      return {
        license_id: mockLicense.id,
        license_key: mockLicense.license_key,
        plan: 'pro',
        status: 'active',
        current_period_end: mockLicense.current_period_end,
        machine_is_active: 1,
        machine_last_seen: new Date(Date.now() - 2 * 3_600_000).toISOString(), // > 1h: update due
        active_machines: 1,
        monthly_changes: 0,
        active_aws_accounts: 0,
      };
    }
    const request = () =>
      createRequest('POST', '/v1/license/validate', {
        license_key: 'RM-TEST-1234-5678-ABCD',
        machine_id: generateMachineId(),
      });

    it('passes logUsage and updateMachineLastSeen promises to waitUntil', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue(staleActiveMachine());
      const waitUntil = vi.fn();
      const ctx = { waitUntil, passThroughOnException: vi.fn() } as unknown as ExecutionContext;

      const response = await handleValidateLicense(request(), env, '1.2.3.4', ctx);

      expect(response.status).toBe(200);
      expect(db.updateMachineLastSeen).toHaveBeenCalledTimes(1);
      expect(db.logUsage).toHaveBeenCalledTimes(1);
      expect(waitUntil).toHaveBeenCalledTimes(2);
      for (const [p] of waitUntil.mock.calls) expect(p).toBeInstanceOf(Promise);
    });

    it('without a context, still fires the writes and a failing write does not fail the request', async () => {
      vi.mocked(db.getLicenseForValidation).mockResolvedValue(staleActiveMachine());
      vi.mocked(db.logUsage).mockRejectedValueOnce(new Error('D1 down'));
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const response = await handleValidateLicense(request(), env, '1.2.3.4');
      await new Promise((r) => setTimeout(r, 0));

      expect(response.status).toBe(200);
      expect(db.logUsage).toHaveBeenCalledTimes(1);
      expect(db.updateMachineLastSeen).toHaveBeenCalledTimes(1);
      expect(errSpy).toHaveBeenCalled();
    });
  });
});
