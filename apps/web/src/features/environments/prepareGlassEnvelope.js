import {
  buildSafeSnapshotPayload,
  computeSeal,
  deriveFlags,
  parseEnv
} from '@sealdiff/core';

/**
 * Parses and seals raw .env text strictly in browser memory.
 * Returns both local-only preview rows and the exact outgoing safe JSON payload.
 */
export async function prepareGlassEnvelope({ projectId, keyBytes, text }) {
  const parsed = parseEnv(text);
  const localRows = [];
  const sealedEntries = [];

  for (const entry of parsed.entries) {
    const flags = deriveFlags(entry);
    const seal = await computeSeal(keyBytes, projectId, entry.name, entry.value);
    localRows.push({
      name: entry.name,
      value: entry.value,
      flags
    });
    sealedEntries.push({
      name: entry.name,
      seal,
      flags
    });
  }

  const safePayload = buildSafeSnapshotPayload(sealedEntries, parsed.duplicates, 'browser');
  return { localRows, safePayload };
}
