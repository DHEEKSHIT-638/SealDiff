export const MAX_FILE_BYTES = 64 * 1024;
export const MAX_LINE_LENGTH = 8 * 1024;
export const MAX_PARSED_VARIABLES = 300;
export const MAX_VALUE_BYTES = 8 * 1024;
export const MAX_ENVIRONMENTS = 6;

export const VARIABLE_NAME_REGEX = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
export const HEX64_REGEX = /^[0-9a-f]{64}$/;

export const ALLOWED_SOURCES = Object.freeze(['browser', 'cli']);
export const ALLOWED_FLAG_KEYS = Object.freeze([
  'empty',
  'placeholder',
  'localhost',
  'whitespace',
  'hashCut'
]);

export const FORBIDDEN_PAYLOAD_FIELDS = Object.freeze([
  'value',
  'raw',
  'secret',
  'contents',
  'content',
  'file',
  'fileName',
  'path',
  'fileContent',
  'projectKey'
]);

/**
 * Builds the exact safe snapshot payload allowed to leave the browser or CLI.
 * Strips/rejects any unexpected properties and ensures zero raw values enter.
 * @param {Array<{ name: string, seal: string, flags: Record<string, boolean> }>} entries
 * @param {Array<{ name: string, count: number }>} [duplicates=[]]
 * @param {'browser' | 'cli'} [source='browser']
 * @returns {{
 *   source: 'browser' | 'cli',
 *   entries: Array<{ name: string, seal: string, flags: { empty: boolean, placeholder: boolean, localhost: boolean, whitespace: boolean, hashCut: boolean } }>,
 *   duplicates: Array<{ name: string, count: number }>
 * }}
 */
export function buildSafeSnapshotPayload(entries, duplicates = [], source = 'browser') {
  if (!ALLOWED_SOURCES.includes(source)) {
    throw new Error(`Invalid snapshot source: expected one of ${ALLOWED_SOURCES.join(', ')}.`);
  }
  if (!Array.isArray(entries)) {
    throw new TypeError('entries must be an array.');
  }
  if (entries.length > MAX_PARSED_VARIABLES) {
    throw new Error(`Snapshot exceeds maximum of ${MAX_PARSED_VARIABLES} entries.`);
  }
  if (!Array.isArray(duplicates)) {
    throw new TypeError('duplicates must be an array.');
  }

  const seenNames = new Set();
  const safeEntries = entries.map((entry) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error('Each snapshot entry must be an object.');
    }
    for (const forbidden of FORBIDDEN_PAYLOAD_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(entry, forbidden)) {
        throw new Error(`Forbidden field "${forbidden}" is not permitted in snapshot payload.`);
      }
    }
    if (typeof entry.name !== 'string' || !VARIABLE_NAME_REGEX.test(entry.name)) {
      throw new Error('Invalid variable name in snapshot entry.');
    }
    if (seenNames.has(entry.name)) {
      throw new Error(`Duplicate entry name "${entry.name}" in sealed snapshot payload.`);
    }
    seenNames.add(entry.name);

    if (typeof entry.seal !== 'string' || !HEX64_REGEX.test(entry.seal)) {
      throw new Error(`Invalid seal format for variable "${entry.name}".`);
    }

    const flags = entry.flags || {};
    return {
      name: entry.name,
      seal: entry.seal,
      flags: {
        empty: Boolean(flags.empty),
        placeholder: Boolean(flags.placeholder),
        localhost: Boolean(flags.localhost),
        whitespace: Boolean(flags.whitespace),
        hashCut: Boolean(flags.hashCut)
      }
    };
  });

  const safeDuplicates = duplicates.map((dup) => {
    if (!dup || typeof dup !== 'object') {
      throw new Error('Each duplicate record must be an object.');
    }
    if (typeof dup.name !== 'string' || !VARIABLE_NAME_REGEX.test(dup.name)) {
      throw new Error('Invalid variable name in duplicates list.');
    }
    if (!Number.isInteger(dup.count) || dup.count < 2) {
      throw new Error(`Invalid duplicate count for "${dup.name}".`);
    }
    return {
      name: dup.name,
      count: dup.count
    };
  });

  return {
    source,
    entries: safeEntries,
    duplicates: safeDuplicates
  };
}
