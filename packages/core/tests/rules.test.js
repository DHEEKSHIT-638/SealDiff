import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  buildEnvironmentMatrix,
  buildSafeSnapshotPayload,
  computeSeal,
  computeVerdict,
  decodeProjectKey,
  deriveFlags,
  encodeBase64Url,
  evaluateRules,
  parseEnv
} from '../src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLES_DIR = path.resolve(__dirname, '../../../samples');

const envs = [
  { id: 'env-local', name: 'local', slug: 'local', order: 0, protected: false },
  { id: 'env-staging', name: 'staging', slug: 'staging', order: 1, protected: false },
  { id: 'env-prod', name: 'production', slug: 'production', order: 2, protected: true }
];

const seal = (ch) => ch.repeat(64);
const defaultFlags = (overrides = {}) => ({
  empty: false,
  placeholder: false,
  localhost: false,
  whitespace: false,
  hashCut: false,
  ...overrides
});

describe('@sealdiff/core rule engine and verdicts', () => {
  it('covers every row of the finding table for protected and non-protected environments', () => {
    const snapshots = {
      'env-local': {
        entries: [
          { name: 'EMPTY_VAR', seal: seal('1'), flags: defaultFlags({ empty: true }) },
          { name: 'PLACE_VAR', seal: seal('2'), flags: defaultFlags({ placeholder: true }) },
          { name: 'URL_VAR', seal: seal('3'), flags: defaultFlags({ localhost: true }) },
          { name: 'JWT_SECRET', seal: seal('a'), flags: defaultFlags() },
          { name: 'MATCH_VAR', seal: seal('b'), flags: defaultFlags() },
          { name: 'DIFFER_CONFIG', seal: seal('c'), flags: defaultFlags() },
          { name: 'HASH_VAR', seal: seal('d'), flags: defaultFlags({ hashCut: true }) },
          { name: 'SPACE_VAR', seal: seal('e'), flags: defaultFlags({ whitespace: true }) },
          { name: 'ONLY_LOCAL', seal: seal('f'), flags: defaultFlags() }
        ],
        duplicates: [{ name: 'HASH_VAR', count: 2 }]
      },
      'env-prod': {
        entries: [
          { name: 'EMPTY_VAR', seal: seal('1'), flags: defaultFlags({ empty: true }) },
          { name: 'PLACE_VAR', seal: seal('2'), flags: defaultFlags({ placeholder: true }) },
          { name: 'URL_VAR', seal: seal('3'), flags: defaultFlags({ localhost: true }) },
          { name: 'JWT_SECRET', seal: seal('a'), flags: defaultFlags() },
          { name: 'MATCH_VAR', seal: seal('9'), flags: defaultFlags() },
          { name: 'DIFFER_CONFIG', seal: seal('c'), flags: defaultFlags() },
          { name: 'HASH_VAR', seal: seal('d'), flags: defaultFlags({ hashCut: true }) },
          { name: 'SPACE_VAR', seal: seal('e'), flags: defaultFlags({ whitespace: true }) },
          { name: 'ONLY_PROD', seal: seal('7'), flags: defaultFlags() }
        ],
        duplicates: [{ name: 'SPACE_VAR', count: 3 }]
      }
    };

    const rules = [
      { variableName: 'MATCH_VAR', requiredIn: ['env-local', 'env-prod'], relation: 'match' },
      { variableName: 'DIFFER_CONFIG', requiredIn: ['env-local', 'env-prod'], relation: 'differ' },
      { variableName: 'NEVER_SEEN_REQUIRED', requiredIn: ['env-prod'], relation: 'any' }
    ];

    const findings = evaluateRules(rules, {
      environments: [envs[0], envs[2]],
      snapshotsByEnvironmentId: snapshots
    });

    const byKey = new Map(
      findings.map((f) => [`${f.environmentId}:${f.variableName}:${f.code}`, f.severity])
    );

    // MISSING
    expect(byKey.get('env-prod:ONLY_LOCAL:MISSING')).toBe('BLOCK');
    expect(byKey.get('env-local:ONLY_PROD:MISSING')).toBe('WARN');
    expect(byKey.get('env-prod:NEVER_SEEN_REQUIRED:MISSING')).toBe('BLOCK');
    expect(byKey.has('env-local:NEVER_SEEN_REQUIRED:MISSING')).toBe(false);

    // EMPTY & PLACEHOLDER
    expect(byKey.get('env-prod:EMPTY_VAR:EMPTY')).toBe('BLOCK');
    expect(byKey.get('env-local:EMPTY_VAR:EMPTY')).toBe('WARN');
    expect(byKey.get('env-prod:PLACE_VAR:PLACEHOLDER')).toBe('BLOCK');
    expect(byKey.get('env-local:PLACE_VAR:PLACEHOLDER')).toBe('WARN');

    // LOCALHOST (BLOCK in protected, no finding in unprotected)
    expect(byKey.get('env-prod:URL_VAR:LOCALHOST')).toBe('BLOCK');
    expect(byKey.has('env-local:URL_VAR:LOCALHOST')).toBe(false);

    // SHARED_SECRET (WARN by default under 'any', no finding in unprotected)
    expect(byKey.get('env-prod:JWT_SECRET:SHARED_SECRET')).toBe('WARN');
    expect(byKey.has('env-local:JWT_SECRET:SHARED_SECRET')).toBe(false);

    // MISMATCH
    expect(byKey.get('env-prod:MATCH_VAR:MISMATCH')).toBe('BLOCK');
    expect(byKey.get('env-local:MATCH_VAR:MISMATCH')).toBe('WARN');

    // MUST_DIFFER (non-secret-like with relation=differ)
    expect(byKey.get('env-prod:DIFFER_CONFIG:MUST_DIFFER')).toBe('BLOCK');
    expect(byKey.has('env-local:DIFFER_CONFIG:MUST_DIFFER')).toBe(false);

    // HASH_CUT, DUPLICATE_KEY, WHITESPACE
    expect(byKey.get('env-prod:HASH_VAR:HASH_CUT')).toBe('WARN');
    expect(byKey.get('env-local:HASH_VAR:HASH_CUT')).toBe('WARN');
    expect(byKey.get('env-local:HASH_VAR:DUPLICATE_KEY')).toBe('WARN');
    expect(byKey.get('env-prod:SPACE_VAR:DUPLICATE_KEY')).toBe('WARN');
    expect(byKey.get('env-prod:SPACE_VAR:WHITESPACE')).toBe('INFO');
    expect(byKey.get('env-local:SPACE_VAR:WHITESPACE')).toBe('INFO');

    // Deterministic sorting: BLOCK first, then WARN, then INFO
    const severities = findings.map((f) => f.severity);
    const firstWarn = severities.indexOf('WARN');
    const firstInfo = severities.indexOf('INFO');
    expect(firstWarn).toBeGreaterThan(0);
    expect(firstInfo).toBeGreaterThan(firstWarn);
  });

  it('escalates SHARED_SECRET to BLOCK when explicit relation is differ', () => {
    const snapshots = {
      'env-staging': { entries: [{ name: 'JWT_SECRET', seal: seal('a'), flags: defaultFlags() }], duplicates: [] },
      'env-prod': { entries: [{ name: 'JWT_SECRET', seal: seal('a'), flags: defaultFlags() }], duplicates: [] }
    };
    const findings = evaluateRules(
      [{ variableName: 'JWT_SECRET', requiredIn: ['env-staging', 'env-prod'], relation: 'differ' }],
      { environments: [envs[1], envs[2]], snapshotsByEnvironmentId: snapshots }
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].code).toBe('SHARED_SECRET');
    expect(findings[0].severity).toBe('BLOCK');
  });

  it('fails closed on missing target snapshot and respects exact waiver fingerprint', () => {
    expect(computeVerdict([], { id: 'env-prod', hasSnapshot: false })).toBe('HOLD');
    expect(
      computeVerdict([{ environmentId: 'env-prod', severity: 'WARN', waived: false }], {
        id: 'env-prod',
        hasSnapshot: true
      })
    ).toBe('PASS');
    expect(
      computeVerdict([{ environmentId: 'env-prod', severity: 'BLOCK', waived: false }], {
        id: 'env-prod',
        hasSnapshot: true
      })
    ).toBe('HOLD');

    const snapshots = {
      'env-prod': {
        entries: [{ name: 'API_URL', seal: seal('4'), flags: defaultFlags({ localhost: true }) }],
        duplicates: []
      }
    };
    const baseFindings = evaluateRules([], {
      environments: [envs[2]],
      snapshotsByEnvironmentId: snapshots
    });
    const finding = baseFindings[0];

    // Matching waiver fingerprint suppresses BLOCK -> PASS
    const waivedFindings = evaluateRules([], {
      environments: [envs[2]],
      snapshotsByEnvironmentId: snapshots,
      waivers: [
        {
          environmentId: 'env-prod',
          variableName: 'API_URL',
          findingCode: 'LOCALHOST',
          findingFingerprint: finding.fingerprint
        }
      ]
    });
    expect(waivedFindings[0].waived).toBe(true);
    expect(computeVerdict(waivedFindings, { id: 'env-prod', hasSnapshot: true })).toBe('PASS');

    // Changed seal invalidates waiver automatically -> HOLD
    const mutatedSnapshots = {
      'env-prod': {
        entries: [{ name: 'API_URL', seal: seal('5'), flags: defaultFlags({ localhost: true }) }],
        duplicates: []
      }
    };
    const reEvaluated = evaluateRules([], {
      environments: [envs[2]],
      snapshotsByEnvironmentId: mutatedSnapshots,
      waivers: [
        {
          environmentId: 'env-prod',
          variableName: 'API_URL',
          findingCode: 'LOCALHOST',
          findingFingerprint: finding.fingerprint
        }
      ]
    });
    expect(reEvaluated[0].waived).toBe(false);
    expect(computeVerdict(reEvaluated, { id: 'env-prod', hasSnapshot: true })).toBe('HOLD');
  });

  it('produces exact expected HOLD and PASS verdicts for the sample fixtures', async () => {
    const keyBytes = decodeProjectKey(`sdl1_${encodeBase64Url(Uint8Array.from({ length: 32 }, (_, i) => i + 1))}`);
    const projectId = '6760a1b2c3d4e5f60718293a';

    async function sealSample(filename) {
      const content = fs.readFileSync(path.join(SAMPLES_DIR, filename), 'utf8');
      const parsed = parseEnv(content);
      const entries = await Promise.all(
        parsed.entries.map(async (entry) => ({
          name: entry.name,
          seal: await computeSeal(keyBytes, projectId, entry.name, entry.value),
          flags: deriveFlags(entry)
        }))
      );
      return buildSafeSnapshotPayload(entries, parsed.duplicates, 'browser');
    }

    const localSnap = await sealSample('local.env.example');
    const stagingSnap = await sealSample('staging.env.example');
    const prodBadSnap = await sealSample('production.env.example');
    const prodFixedSnap = await sealSample('production-fixed.env.example');

    const rules = [
      {
        variableName: 'JWT_SECRET',
        requiredIn: ['env-local', 'env-staging', 'env-prod'],
        relation: 'differ'
      }
    ];

    const holdMatrix = buildEnvironmentMatrix({
      environments: envs,
      snapshotsByEnvironmentId: {
        'env-local': localSnap,
        'env-staging': stagingSnap,
        'env-prod': prodBadSnap
      },
      rules
    });

    const prodHold = holdMatrix.environments.find((e) => e.environmentId === 'env-prod');
    expect(prodHold.verdict).toBe('HOLD');
    const prodCodes = holdMatrix.findings
      .filter((f) => f.environmentId === 'env-prod')
      .map((f) => `${f.variableName}:${f.code}:${f.severity}`);
    expect(prodCodes).toEqual([
      'API_URL:LOCALHOST:BLOCK',
      'FEATURE_FLAG_AUDIT:MISSING:BLOCK',
      'JWT_SECRET:SHARED_SECRET:BLOCK',
      'WEBHOOK_TOKEN:PLACEHOLDER:BLOCK'
    ]);

    const passMatrix = buildEnvironmentMatrix({
      environments: envs,
      snapshotsByEnvironmentId: {
        'env-local': localSnap,
        'env-staging': stagingSnap,
        'env-prod': prodFixedSnap
      },
      rules
    });

    expect(passMatrix.environments.every((e) => e.verdict === 'PASS')).toBe(true);
    expect(passMatrix.findings).toEqual([]);
  });
});
