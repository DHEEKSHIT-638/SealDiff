import { evaluateRules, ALLOWED_RELATIONS } from './evaluateRules.js';
import { computeSealGlyph } from '../crypto/sealGlyph.js';

/**
 * Computes fail-closed verdict (`PASS` | `HOLD`) for a single environment.
 * Returns `HOLD` if the target environment has no latest snapshot or has any
 * unwaived `BLOCK` finding.
 *
 * @param {Array<{ environmentId: string, severity: string, waived?: boolean }>} findings
 * @param {{ id: string, hasSnapshot?: boolean }} targetEnvironment
 * @returns {'PASS' | 'HOLD'}
 */
export function computeVerdict(findings, targetEnvironment) {
  if (!targetEnvironment || !targetEnvironment.hasSnapshot) {
    return 'HOLD';
  }
  const envId = String(targetEnvironment.id);
  const hasBlocker = (findings || []).some(
    (finding) =>
      String(finding.environmentId) === envId &&
      finding.severity === 'BLOCK' &&
      !finding.waived
  );
  return hasBlocker ? 'HOLD' : 'PASS';
}

function getSnapshot(snapshotsByEnv, envId) {
  if (!snapshotsByEnv) return null;
  if (snapshotsByEnv instanceof Map) return snapshotsByEnv.get(envId) || null;
  return snapshotsByEnv[envId] || null;
}

function compareStrings(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Builds the complete deterministic environment comparison matrix, per-environment
 * verdicts, counts, and sorted findings.
 *
 * @param {{
 *   environments: Array<{ id: string, name: string, slug?: string, order?: number, protected: boolean }>,
 *   snapshotsByEnvironmentId: Map<string, any> | Record<string, any>,
 *   rules?: Array<{ variableName: string, requiredIn?: string[], relation?: 'any' | 'match' | 'differ' }>,
 *   waivers?: Array<any>
 * }} params
 */
export function buildEnvironmentMatrix({
  environments = [],
  snapshotsByEnvironmentId = {},
  rules = [],
  waivers = []
}) {
  const sortedEnvs = [...environments].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0) || compareStrings(String(a.id), String(b.id))
  );
  const findings = evaluateRules(rules, {
    environments: sortedEnvs,
    snapshotsByEnvironmentId,
    waivers
  });

  const allEnvIds = sortedEnvs.map((e) => String(e.id));
  const rulesByVar = new Map();
  for (const rule of rules) {
    if (rule && rule.variableName) {
      rulesByVar.set(rule.variableName, {
        variableName: rule.variableName,
        requiredIn: Array.isArray(rule.requiredIn) ? rule.requiredIn.map(String) : [],
        relation: ALLOWED_RELATIONS.includes(rule.relation) ? rule.relation : 'any'
      });
    }
  }

  const variableSet = new Set(rulesByVar.keys());
  const environmentSummaries = sortedEnvs.map((env) => {
    const envId = String(env.id);
    const snapshot = getSnapshot(snapshotsByEnvironmentId, envId);
    const hasSnapshot = Boolean(snapshot);
    if (snapshot) {
      for (const entry of snapshot.entries || []) {
        variableSet.add(entry.name);
      }
      for (const dup of snapshot.duplicates || []) {
        variableSet.add(dup.name);
      }
    }

    const envFindings = findings.filter((f) => f.environmentId === envId && !f.waived);
    const blockerCount = envFindings.filter((f) => f.severity === 'BLOCK').length;
    const warningCount = envFindings.filter((f) => f.severity === 'WARN').length;
    const infoCount = envFindings.filter((f) => f.severity === 'INFO').length;

    const verdict = computeVerdict(findings, { id: envId, hasSnapshot });

    return {
      environmentId: envId,
      name: env.name,
      slug: env.slug || env.name.toLowerCase(),
      order: env.order ?? 0,
      protected: Boolean(env.protected),
      hasSnapshot,
      snapshotMeta: snapshot
        ? {
            id: snapshot._id ? String(snapshot._id) : snapshot.id ? String(snapshot.id) : null,
            source: snapshot.source || null,
            createdAt: snapshot.createdAt || null,
            entryCount: (snapshot.entries || []).length,
            duplicateCount: (snapshot.duplicates || []).length
          }
        : null,
      verdict,
      statusLabel: hasSnapshot ? verdict : 'No file yet',
      blockerCount,
      warningCount,
      infoCount
    };
  });

  const rows = Array.from(variableSet)
    .sort(compareStrings)
    .map((variableName) => {
      const rule = rulesByVar.get(variableName);
      const effectiveRule = rule || {
        variableName,
        requiredIn: allEnvIds,
        relation: 'any',
        isDefault: true
      };

      const cells = {};
      for (const env of sortedEnvs) {
        const envId = String(env.id);
        const snapshot = getSnapshot(snapshotsByEnvironmentId, envId);
        const entry = snapshot?.entries?.find((e) => e.name === variableName) || null;
        const cellFindings = findings.filter(
          (f) => f.environmentId === envId && f.variableName === variableName
        );

        cells[envId] = {
          hasSnapshot: Boolean(snapshot),
          present: Boolean(entry),
          seal: entry ? entry.seal : null,
          glyph: entry ? computeSealGlyph(entry.seal) : null,
          flags: entry ? entry.flags : null,
          findings: cellFindings
        };
      }

      return {
        variableName,
        rule: {
          variableName,
          requiredIn: effectiveRule.requiredIn,
          relation: effectiveRule.relation,
          isDefault: Boolean(effectiveRule.isDefault)
        },
        cells
      };
    });

  return {
    environments: environmentSummaries,
    rows,
    findings
  };
}
