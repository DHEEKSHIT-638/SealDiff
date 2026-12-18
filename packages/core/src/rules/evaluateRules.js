export const SECRET_LIKE_PATTERN = /(SECRET|KEY|TOKEN|PASSWORD|PASSWD|PRIVATE|_URI$|DATABASE_URL)/i;

export const SEVERITY_ORDER = Object.freeze({
  BLOCK: 0,
  WARN: 1,
  INFO: 2
});

export const ALLOWED_RELATIONS = Object.freeze(['any', 'match', 'differ']);

/**
 * Heuristic check for secret-like variable names.
 * @param {string} variableName
 * @returns {boolean}
 */
export function isSecretLikeVariable(variableName) {
  return SECRET_LIKE_PATTERN.test(variableName);
}

function compareStrings(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Normalizes snapshot lookup from Map or plain object keyed by string environment ID.
 * @param {Map<string, any> | Record<string, any>} snapshotsByEnvironmentId
 * @param {string} envId
 */
function getSnapshot(snapshotsByEnvironmentId, envId) {
  if (!snapshotsByEnvironmentId) return null;
  if (snapshotsByEnvironmentId instanceof Map) {
    return snapshotsByEnvironmentId.get(envId) || null;
  }
  return snapshotsByEnvironmentId[envId] || null;
}

function buildFindingCopy(code, envName, variableName, relatedNames = []) {
  const peerList = relatedNames.join(', ');
  switch (code) {
    case 'MISSING':
      return {
        message: `${variableName} is missing in ${envName}.`,
        whyItMatters: 'Missing required variables often cause startup crashes or silent feature misbehaviour after deployment.',
        remediation: `Define ${variableName} in ${envName} or update the project rule if this environment does not require it.`
      };
    case 'EMPTY':
      return {
        message: `${variableName} has an empty value in ${envName}.`,
        whyItMatters: 'Empty strings satisfy presence checks while breaking signing keys, database URIs, or external integrations.',
        remediation: `Set a valid non-empty value for ${variableName} in ${envName} and re-seal the snapshot.`
      };
    case 'PLACEHOLDER':
      return {
        message: `${variableName} appears to use a placeholder value in ${envName}.`,
        whyItMatters: 'Unreplaced template tokens such as changeme or <...> in deployment configs create security and outage risks.',
        remediation: `Replace the placeholder value for ${variableName} in ${envName} with an environment-appropriate value.`
      };
    case 'LOCALHOST':
      return {
        message: `${variableName} points to a loopback/localhost host in protected environment ${envName}.`,
        whyItMatters: 'Loopback endpoints (localhost, 127.0.0.1, ::1) fail or hit the wrong service once deployed beyond local development.',
        remediation: `Update ${variableName} in ${envName} to the deployed target hostname instead of a loopback address.`
      };
    case 'SHARED_SECRET':
      return {
        message: `Secret-like variable ${variableName} in ${envName} has the same HMAC seal as unprotected environment(s): ${peerList}.`,
        whyItMatters: 'Reusing secrets between local/staging and protected environments weakens blast-radius isolation.',
        remediation: `Rotate ${variableName} so ${envName} uses a distinct value not shared with unprotected environments.`
      };
    case 'MISMATCH':
      return {
        message: `${variableName} is configured with relation "match", but seals differ across uploaded environments (${peerList}).`,
        whyItMatters: 'Variables expected to remain aligned across environments have drifted out of sync.',
        remediation: `Align ${variableName} across the required environments or relax the rule relation.`
      };
    case 'MUST_DIFFER':
      return {
        message: `${variableName} is configured with relation "differ", but ${envName} shares the same seal as ${peerList}.`,
        whyItMatters: 'Environment-specific identifiers or endpoints must not accidentally share the same value across environments.',
        remediation: `Set a distinct value for ${variableName} in ${envName}.`
      };
    case 'HASH_CUT':
      return {
        message: `${variableName} in ${envName} had an unquoted "#" treated as an inline comment during local parsing.`,
        whyItMatters: 'If the intended value contained "#", dotenv truncated it before sealing; if intentional, this is harmless.',
        remediation: `Verify locally that ${variableName} was not truncated; wrap values containing "#" in quotes if needed.`
      };
    case 'DUPLICATE_KEY':
      return {
        message: `${variableName} appears multiple times in ${envName} (last occurrence kept).`,
        whyItMatters: 'Duplicate keys can silently override earlier values depending on file order.',
        remediation: `Remove duplicate definitions of ${variableName} in the ${envName} .env file.`
      };
    case 'WHITESPACE':
      return {
        message: `${variableName} in ${envName} has leading or trailing whitespace inside quotes.`,
        whyItMatters: 'Accidental spaces inside quotes can break token verification or URL parsing; keep only if intentional.',
        remediation: `Check ${variableName} locally and trim surrounding spaces inside quotes unless whitespace is required.`
      };
    default:
      return {
        message: `${variableName} triggered ${code} in ${envName}.`,
        whyItMatters: 'Configuration anomaly detected.',
        remediation: `Review ${variableName} in ${envName}.`
      };
  }
}

/**
 * Evaluates deterministic configuration findings across environments from safe metadata only.
 * Pure function: no Express, Mongoose, React, or filesystem dependency.
 *
 * @param {Array<{ variableName: string, requiredIn?: string[], relation?: 'any' | 'match' | 'differ' }>} rules
 * @param {{
 *   environments: Array<{ id: string, name: string, slug?: string, order?: number, protected: boolean }>,
 *   snapshotsByEnvironmentId: Map<string, any> | Record<string, any>,
 *   waivers?: Array<{ environmentId: string, variableName: string, findingCode: string, findingFingerprint: string }>
 * }} environmentData
 * @returns {Array<{
 *   environmentId: string,
 *   environmentName: string,
 *   environmentSlug: string,
 *   variableName: string,
 *   code: string,
 *   severity: 'BLOCK' | 'WARN' | 'INFO',
 *   fingerprint: string,
 *   waived: boolean,
 *   relatedEnvironmentIds: string[],
 *   message: string,
 *   whyItMatters: string,
 *   remediation: string
 * }>}
 */
export function evaluateRules(rules = [], environmentData) {
  const environments = [...(environmentData?.environments || [])].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0) || compareStrings(String(a.id), String(b.id))
  );
  const snapshotsByEnv = environmentData?.snapshotsByEnvironmentId || {};
  const waivers = environmentData?.waivers || [];

  const waiverSet = new Set(
    waivers.map(
      (w) =>
        `${String(w.environmentId)}:${w.variableName}:${w.findingCode}:${w.findingFingerprint}`
    )
  );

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

  // Index uploaded snapshots and entry maps by environmentId.
  const uploadedEnvs = [];
  const entriesByEnv = new Map();
  const discoveredVars = new Set(rulesByVar.keys());

  for (const env of environments) {
    const envId = String(env.id);
    const snapshot = getSnapshot(snapshotsByEnv, envId);
    if (!snapshot) continue;

    uploadedEnvs.push({ ...env, id: envId, snapshot });
    const varMap = new Map();
    for (const entry of snapshot.entries || []) {
      varMap.set(entry.name, entry);
      discoveredVars.add(entry.name);
    }
    entriesByEnv.set(envId, varMap);
  }

  const findings = [];
  const allEnvIds = environments.map((e) => String(e.id));

  function pushFinding({
    env,
    variableName,
    code,
    severity,
    fingerprintState,
    relatedEnvironmentIds = [],
    relatedEnvNames = []
  }) {
    const envId = String(env.id);
    const fingerprint = `${code}:${envId}:${variableName}:${fingerprintState}`;
    const waived = waiverSet.has(`${envId}:${variableName}:${code}:${fingerprint}`);
    const copy = buildFindingCopy(code, env.name, variableName, relatedEnvNames);

    findings.push({
      environmentId: envId,
      environmentName: env.name,
      environmentSlug: env.slug || env.name.toLowerCase(),
      variableName,
      code,
      severity,
      fingerprint,
      waived,
      relatedEnvironmentIds,
      ...copy
    });
  }

  // Duplicate key findings per uploaded snapshot.
  for (const env of uploadedEnvs) {
    for (const dup of env.snapshot.duplicates || []) {
      if (dup && dup.count > 1) {
        pushFinding({
          env,
          variableName: dup.name,
          code: 'DUPLICATE_KEY',
          severity: 'WARN',
          fingerprintState: `count=${dup.count}`
        });
      }
    }
  }

  // Per-variable and cross-environment findings across uploaded environments.
  const sortedVars = Array.from(discoveredVars).sort(compareStrings);
  for (const variableName of sortedVars) {
    const rule = rulesByVar.get(variableName);
    const requiredSet = new Set(rule ? rule.requiredIn : allEnvIds);
    const relation = rule ? rule.relation : 'any';
    const isSecretLike = isSecretLikeVariable(variableName);

    const presentEnvs = [];

    for (const env of uploadedEnvs) {
      const envEntries = entriesByEnv.get(env.id);
      const entry = envEntries?.get(variableName);

      if (!entry) {
        if (requiredSet.has(env.id)) {
          pushFinding({
            env,
            variableName,
            code: 'MISSING',
            severity: env.protected ? 'BLOCK' : 'WARN',
            fingerprintState: 'absent'
          });
        }
        continue;
      }

      presentEnvs.push({ env, entry });
      const flags = entry.flags || {};

      if (flags.empty) {
        pushFinding({
          env,
          variableName,
          code: 'EMPTY',
          severity: env.protected ? 'BLOCK' : 'WARN',
          fingerprintState: entry.seal
        });
      }

      if (flags.placeholder) {
        pushFinding({
          env,
          variableName,
          code: 'PLACEHOLDER',
          severity: env.protected ? 'BLOCK' : 'WARN',
          fingerprintState: entry.seal
        });
      }

      if (flags.localhost && env.protected) {
        pushFinding({
          env,
          variableName,
          code: 'LOCALHOST',
          severity: 'BLOCK',
          fingerprintState: entry.seal
        });
      }

      if (flags.hashCut) {
        pushFinding({
          env,
          variableName,
          code: 'HASH_CUT',
          severity: 'WARN',
          fingerprintState: entry.seal
        });
      }

      if (flags.whitespace) {
        pushFinding({
          env,
          variableName,
          code: 'WHITESPACE',
          severity: 'INFO',
          fingerprintState: entry.seal
        });
      }
    }

    if (presentEnvs.length < 2) {
      continue;
    }

    // Cross-environment: SHARED_SECRET (protected env matches unprotected env seal).
    if (isSecretLike) {
      for (const { env, entry } of presentEnvs) {
        if (!env.protected) continue;
        const matchingUnprotected = presentEnvs.filter(
          (other) => !other.env.protected && other.entry.seal === entry.seal
        );
        if (matchingUnprotected.length > 0) {
          const relatedIds = matchingUnprotected.map((m) => m.env.id);
          const relatedNames = matchingUnprotected.map((m) => m.env.name);
          pushFinding({
            env,
            variableName,
            code: 'SHARED_SECRET',
            severity: relation === 'differ' ? 'BLOCK' : 'WARN',
            fingerprintState: `${entry.seal}:${relatedIds.join(',')}`,
            relatedEnvironmentIds: relatedIds,
            relatedEnvNames: relatedNames
          });
        }
      }
    }

    // Cross-environment: MISMATCH (explicit match relation with differing seals).
    if (relation === 'match') {
      const distinctSeals = new Set(presentEnvs.map((p) => p.entry.seal));
      if (distinctSeals.size > 1) {
        const allPresentIds = presentEnvs.map((p) => p.env.id);
        const allPresentNames = presentEnvs.map((p) => p.env.name);
        const combinedSeals = presentEnvs.map((p) => `${p.env.id}=${p.entry.seal}`).join('|');
        for (const { env } of presentEnvs) {
          pushFinding({
            env,
            variableName,
            code: 'MISMATCH',
            severity: env.protected ? 'BLOCK' : 'WARN',
            fingerprintState: combinedSeals,
            relatedEnvironmentIds: allPresentIds.filter((id) => id !== env.id),
            relatedEnvNames: allPresentNames
          });
        }
      }
    }

    // Cross-environment: MUST_DIFFER (explicit differ relation, equal seals, non-secret-like).
    if (relation === 'differ' && !isSecretLike) {
      for (const { env, entry } of presentEnvs) {
        if (!env.protected) continue;
        const matchingPeers = presentEnvs.filter(
          (other) => other.env.id !== env.id && other.entry.seal === entry.seal
        );
        if (matchingPeers.length > 0) {
          const relatedIds = matchingPeers.map((m) => m.env.id);
          const relatedNames = matchingPeers.map((m) => m.env.name);
          pushFinding({
            env,
            variableName,
            code: 'MUST_DIFFER',
            severity: 'BLOCK',
            fingerprintState: `${entry.seal}:${relatedIds.join(',')}`,
            relatedEnvironmentIds: relatedIds,
            relatedEnvNames: relatedNames
          });
        }
      }
    }
  }

  findings.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      compareStrings(a.variableName, b.variableName) ||
      compareStrings(a.code, b.code) ||
      compareStrings(a.environmentId, b.environmentId)
  );

  return findings;
}
