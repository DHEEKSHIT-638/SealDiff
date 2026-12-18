import fs from 'node:fs';
import {
  MAX_FILE_BYTES,
  SEALDIFF_CORE_VERSION,
  buildSafeSnapshotPayload,
  computeKeyCheck,
  computeSeal,
  decodeProjectKey,
  deriveFlags,
  parseEnv
} from '@sealdiff/core';

export const EXIT_PASS = 0;
export const EXIT_HOLD = 1;
export const EXIT_ERROR = 2;

const REQUEST_TIMEOUT_MS = 15_000;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function parseCheckArgs(argv) {
  let envName = null;
  let filePath = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--key' || arg.startsWith('--key=') || arg === '--token' || arg.startsWith('--token=')) {
      return {
        error:
          'Refusing credential CLI arguments. Supply SEALDIFF_TOKEN and SEALDIFF_KEY via environment variables only.'
      };
    }
    if ((arg === '--help' || arg === '-h') && i === 0 && argv.length === 1) {
      return { help: true };
    }
    if (arg === '--env') {
      if (i + 1 >= argv.length) {
        return { error: 'Missing value for --env.' };
      }
      envName = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--env=')) {
      envName = arg.slice('--env='.length);
    } else if (arg === '--file') {
      if (i + 1 >= argv.length) {
        return { error: 'Missing value for --file.' };
      }
      filePath = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--file=')) {
      filePath = arg.slice('--file='.length);
    } else {
      return { error: `Unknown argument: ${arg}` };
    }
  }

  if (!envName || !filePath) {
    return { error: 'Both --env <environment> and --file <path> are required.' };
  }

  return { envName, filePath };
}

function validateUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:') {
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    }
    if (parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    }
    return null;
  } catch {
    return null;
  }
}

function formatUsage() {
  return [
    'Usage: sealdiff check --env <environment> --file <path>',
    '',
    'Required environment variables:',
    '  SEALDIFF_URL    Base URL of the Sealdiff server (HTTPS, or HTTP for loopback only)',
    '  SEALDIFF_TOKEN  Project-scoped CI bearer token',
    '  SEALDIFF_KEY    Project key (sdl1_...)',
    '',
    'Exit codes: 0 = PASS, 1 = HOLD, 2 = evaluation error'
  ].join('\n');
}

/**
 * Runs the Sealdiff CLI (`sealdiff check --env <env> --file <path>`).
 * Exit codes: 0 = PASS, 1 = HOLD, 2 = evaluation could not be completed safely.
 *
 * @param {string[]} [argv=[]]
 * @param {{
 *   env?: Record<string, string | undefined>,
 *   stdout?: (line: string) => void,
 *   stderr?: (line: string) => void,
 *   fetchImpl?: typeof fetch,
 *   readFileImpl?: (path: string) => Uint8Array
 * }} [deps={}]
 * @returns {Promise<number>}
 */
export async function runCli(argv = [], deps = {}) {
  const envVars = deps.env || process.env;
  const stdout = deps.stdout || ((msg) => console.log(msg));
  const stderr = deps.stderr || ((msg) => console.error(msg));
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const readFileImpl = deps.readFileImpl || ((p) => fs.readFileSync(p));

  const [subcommand, ...rest] = argv;
  if (argv.length === 0 || subcommand === '--help' || subcommand === '-h') {
    stdout(formatUsage());
    return EXIT_PASS;
  }

  if (subcommand === '--version' || subcommand === '-v') {
    stdout(`sealdiff 0.1.0 (core ${SEALDIFF_CORE_VERSION})`);
    return EXIT_PASS;
  }

  if (subcommand !== 'check') {
    stderr(`Unknown command "${subcommand}". Run "sealdiff --help" for usage.`);
    return EXIT_ERROR;
  }

  const parsedArgs = parseCheckArgs(rest);
  if (parsedArgs.help) {
    stdout(formatUsage());
    return EXIT_PASS;
  }
  if (parsedArgs.error) {
    stderr(parsedArgs.error);
    return EXIT_ERROR;
  }

  const baseUrl = validateUrl(envVars.SEALDIFF_URL);
  const token = typeof envVars.SEALDIFF_TOKEN === 'string' ? envVars.SEALDIFF_TOKEN.trim() : '';
  const projectKey = typeof envVars.SEALDIFF_KEY === 'string' ? envVars.SEALDIFF_KEY.trim() : '';

  if (!baseUrl || !token || !projectKey) {
    stderr(
      'Missing or invalid SEALDIFF_URL, SEALDIFF_TOKEN, or SEALDIFF_KEY environment variables.'
    );
    return EXIT_ERROR;
  }

  let keyBytes;
  try {
    keyBytes = decodeProjectKey(projectKey);
  } catch (err) {
    stderr(err instanceof Error ? err.message : 'Invalid project key.');
    return EXIT_ERROR;
  }

  // 1-2. Read and parse candidate file locally; derive flags locally.
  let rawBytes;
  try {
    rawBytes = readFileImpl(parsedArgs.filePath);
    if (rawBytes.byteLength > MAX_FILE_BYTES) {
      stderr(`Candidate file exceeds maximum size of ${MAX_FILE_BYTES} bytes.`);
      return EXIT_ERROR;
    }
  } catch {
    stderr('Unable to read candidate environment file.');
    return EXIT_ERROR;
  }

  let parsedEnv;
  try {
    parsedEnv = parseEnv(rawBytes);
  } catch (err) {
    stderr(err instanceof Error ? err.message : 'Failed to parse candidate file locally.');
    return EXIT_ERROR;
  }

  // 3. Fetch token-scoped gate context.
  let contextRes;
  let contextData;
  try {
    contextRes = await fetchImpl(`${baseUrl}/api/v1/gate/context`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    contextData = await contextRes.json().catch(() => null);
  } catch {
    stderr('Network error while contacting Sealdiff gate context endpoint.');
    return EXIT_ERROR;
  }

  if (!contextRes.ok || !contextData || !contextData.projectId || !contextData.keyCheck) {
    const safeCode = contextData?.error?.code || `HTTP_${contextRes.status}`;
    stderr(`Gate context request failed (${safeCode}).`);
    return EXIT_ERROR;
  }

  const allowedEnvs = Array.isArray(contextData.allowedEnvironments)
    ? contextData.allowedEnvironments
    : [];
  const targetQuery = parsedArgs.envName.trim().toLowerCase();
  const targetEnv = allowedEnvs.find(
    (e) =>
      e.id === parsedArgs.envName.trim() ||
      e.slug === targetQuery ||
      (typeof e.name === 'string' && e.name.toLowerCase() === targetQuery)
  );

  if (!targetEnv) {
    stderr(`Target environment "${parsedArgs.envName}" is not allowed or not found for this CI token.`);
    return EXIT_ERROR;
  }

  // 4-5. Compute and compare keyCheck locally before sealing or calling /gate/check.
  try {
    const localKeyCheck = await computeKeyCheck(keyBytes, String(contextData.projectId));
    if (localKeyCheck !== contextData.keyCheck) {
      stderr('Wrong project key: local verifier does not match target project.');
      return EXIT_ERROR;
    }
  } catch {
    stderr('Local key verification failed.');
    return EXIT_ERROR;
  }

  // 6-7. Seal candidate values locally and build safe payload.
  let safePayload;
  try {
    const sealedEntries = [];
    for (const entry of parsedEnv.entries) {
      const flags = deriveFlags(entry);
      const seal = await computeSeal(
        keyBytes,
        String(contextData.projectId),
        entry.name,
        entry.value
      );
      sealedEntries.push({ name: entry.name, seal, flags });
    }
    safePayload = buildSafeSnapshotPayload(sealedEntries, parsedEnv.duplicates, 'cli');
  } catch (err) {
    stderr(err instanceof Error ? err.message : 'Failed to seal candidate variables locally.');
    return EXIT_ERROR;
  }

  // 8. Evaluate candidate via /api/v1/gate/check.
  let checkRes;
  let checkData;
  try {
    checkRes = await fetchImpl(`${baseUrl}/api/v1/gate/check`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        environment: targetEnv.id,
        ...safePayload
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    checkData = await checkRes.json().catch(() => null);
  } catch {
    stderr('Network error while contacting Sealdiff gate check endpoint.');
    return EXIT_ERROR;
  }

  if (!checkRes.ok || !checkData || (checkData.verdict !== 'PASS' && checkData.verdict !== 'HOLD')) {
    const safeCode = checkData?.error?.code || `HTTP_${checkRes.status}`;
    stderr(`Gate evaluation failed (${safeCode}).`);
    return EXIT_ERROR;
  }

  // 9-10. Print redacted verdict and findings; return exact exit code.
  const findings = Array.isArray(checkData.findings) ? checkData.findings : [];
  stdout(
    `SEALDIFF GATE: ${checkData.verdict} (${targetEnv.name} · ${checkData.blockerCount ?? 0} blockers, ${checkData.warningCount ?? 0} warnings)`
  );
  for (const finding of findings) {
    stdout(`- [${finding.severity}] ${finding.variableName} (${finding.code}): ${finding.message}`);
  }

  return checkData.verdict === 'PASS' ? EXIT_PASS : EXIT_HOLD;
}
