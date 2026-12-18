import {
  MAX_FILE_BYTES,
  MAX_LINE_LENGTH,
  MAX_PARSED_VARIABLES,
  MAX_VALUE_BYTES,
  VARIABLE_NAME_REGEX
} from '../schemas/payload.js';

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

/**
 * Error thrown when local .env parsing fails.
 * Never embeds raw line contents or secret values.
 */
export class EnvParseError extends Error {
  /**
   * @param {string} message
   * @param {number | null} [line=null]
   */
  constructor(message, line = null) {
    super(line ? `Line ${line}: ${message}` : message);
    this.name = 'EnvParseError';
    this.line = line;
  }
}

/**
 * Parses a .env UTF-8 string (or Uint8Array) locally without mutating values before sealing.
 * Matches dotenv v18 comment, quote, escape, and last-wins duplicate semantics while
 * extracting local-only formatting metadata (`whitespace`, `hashCut`) and duplicate counts.
 *
 * @param {string | Uint8Array} input
 * @returns {{
 *   entries: Array<{ name: string, value: string, line: number, localSourceMetadata: { quoted: boolean, quoteChar: string | null, whitespace: boolean, hashCut: boolean } }>,
 *   duplicates: Array<{ name: string, count: number }>
 * }}
 */
export function parseEnv(input) {
  let content;
  if (input instanceof Uint8Array) {
    if (input.byteLength > MAX_FILE_BYTES) {
      throw new EnvParseError(`Input exceeds maximum file size of ${MAX_FILE_BYTES} bytes.`);
    }
    try {
      content = utf8Decoder.decode(input);
    } catch {
      throw new EnvParseError('Input is not valid UTF-8 text.');
    }
  } else if (typeof input === 'string') {
    if (utf8Encoder.encode(input).byteLength > MAX_FILE_BYTES) {
      throw new EnvParseError(`Input exceeds maximum file size of ${MAX_FILE_BYTES} bytes.`);
    }
    content = input;
  } else {
    throw new EnvParseError('Environment input must be a UTF-8 string or Uint8Array.');
  }

  // Strip leading UTF-8 BOM if present.
  if (content.charCodeAt(0) === 0xfeff) {
    content = content.slice(1);
  }

  // Normalize CRLF / CR line endings to LF to match dotenv.
  const normalized = content.replace(/\r\n?/g, '\n');

  // Enforce per-line length limit before scanning.
  const rawLines = normalized.split('\n');
  for (let i = 0; i < rawLines.length; i += 1) {
    if (rawLines[i].length > MAX_LINE_LENGTH) {
      throw new EnvParseError(
        `Line exceeds maximum length of ${MAX_LINE_LENGTH} characters.`,
        i + 1
      );
    }
  }

  const entryMap = new Map();
  const counts = new Map();

  let index = 0;
  let line = 1;
  const len = normalized.length;

  while (index < len) {
    // Skip horizontal whitespace at line start.
    while (index < len && (normalized[index] === ' ' || normalized[index] === '\t')) {
      index += 1;
    }

    if (index >= len) break;

    // Empty line.
    if (normalized[index] === '\n') {
      index += 1;
      line += 1;
      continue;
    }

    // Comment line.
    if (normalized[index] === '#') {
      while (index < len && normalized[index] !== '\n') {
        index += 1;
      }
      if (index < len && normalized[index] === '\n') {
        index += 1;
        line += 1;
      }
      continue;
    }

    const assignmentLine = line;

    // Optional `export ` prefix.
    if (
      normalized.startsWith('export', index) &&
      (normalized[index + 6] === ' ' || normalized[index + 6] === '\t')
    ) {
      index += 6;
      while (index < len && (normalized[index] === ' ' || normalized[index] === '\t')) {
        index += 1;
      }
    }

    // Read variable name up to whitespace, '=', ':', or newline.
    const nameStart = index;
    while (
      index < len &&
      normalized[index] !== '=' &&
      normalized[index] !== ':' &&
      normalized[index] !== ' ' &&
      normalized[index] !== '\t' &&
      normalized[index] !== '\n'
    ) {
      index += 1;
    }

    const name = normalized.slice(nameStart, index);
    if (!name || !VARIABLE_NAME_REGEX.test(name)) {
      throw new EnvParseError(
        'Invalid variable name or malformed assignment syntax.',
        assignmentLine
      );
    }

    // Expect '=' (with optional spaces) or ': ' separator.
    while (index < len && (normalized[index] === ' ' || normalized[index] === '\t')) {
      index += 1;
    }

    if (index >= len || (normalized[index] !== '=' && normalized[index] !== ':')) {
      throw new EnvParseError('Missing "=" separator in assignment.', assignmentLine);
    }

    if (normalized[index] === ':') {
      index += 1;
      if (index >= len || (normalized[index] !== ' ' && normalized[index] !== '\t')) {
        throw new EnvParseError('Invalid ":" separator in assignment.', assignmentLine);
      }
      while (index < len && (normalized[index] === ' ' || normalized[index] === '\t')) {
        index += 1;
      }
    } else {
      index += 1;
      while (index < len && (normalized[index] === ' ' || normalized[index] === '\t')) {
        index += 1;
      }
    }

    let value;
    let quoted = false;
    let quoteChar = null;
    let hashCut = false;
    let whitespace = false;

    const nextChar = index < len ? normalized[index] : '\n';
    if (nextChar === "'" || nextChar === '"' || nextChar === '`') {
      quoted = true;
      quoteChar = nextChar;
      index += 1;
      const valueStart = index;
      let closed = false;

      while (index < len) {
        const ch = normalized[index];
        if (ch === '\\' && index + 1 < len && normalized[index + 1] === quoteChar) {
          index += 2;
          continue;
        }
        if (ch === quoteChar) {
          closed = true;
          break;
        }
        if (ch === '\n') {
          line += 1;
        }
        index += 1;
      }

      if (!closed) {
        throw new EnvParseError('Unterminated quoted value.', assignmentLine);
      }

      const rawInner = normalized.slice(valueStart, index);
      index += 1; // Consume closing quote.

      // After closing quote, allow only horizontal whitespace and optional trailing comment.
      while (index < len && (normalized[index] === ' ' || normalized[index] === '\t')) {
        index += 1;
      }
      if (index < len && normalized[index] === '#') {
        while (index < len && normalized[index] !== '\n') {
          index += 1;
        }
      } else if (index < len && normalized[index] !== '\n') {
        throw new EnvParseError('Unexpected trailing characters after quoted value.', line);
      }

      value = rawInner;
      if (quoteChar === '"') {
        value = value.replace(/\\n/g, '\n').replace(/\\r/g, '\r');
      }
      whitespace = value.length > 0 && value !== value.trim();
    } else {
      const valueStart = index;
      while (index < len && normalized[index] !== '\n' && normalized[index] !== '#') {
        index += 1;
      }
      const rawUnquoted = normalized.slice(valueStart, index);
      if (index < len && normalized[index] === '#') {
        hashCut = true;
        while (index < len && normalized[index] !== '\n') {
          index += 1;
        }
      }
      value = rawUnquoted.trim();
    }

    if (index < len && normalized[index] === '\n') {
      index += 1;
      line += 1;
    }

    if (utf8Encoder.encode(value).byteLength > MAX_VALUE_BYTES) {
      throw new EnvParseError(
        `Parsed value exceeds maximum length of ${MAX_VALUE_BYTES} bytes.`,
        assignmentLine
      );
    }

    const prevCount = counts.get(name) || 0;
    counts.set(name, prevCount + 1);

    if (!entryMap.has(name) && entryMap.size >= MAX_PARSED_VARIABLES) {
      throw new EnvParseError(
        `Snapshot exceeds maximum of ${MAX_PARSED_VARIABLES} parsed variables.`,
        assignmentLine
      );
    }

    // Last occurrence wins, matching dotenv behaviour.
    entryMap.delete(name);
    entryMap.set(name, {
      name,
      value,
      line: assignmentLine,
      localSourceMetadata: {
        quoted,
        quoteChar,
        whitespace,
        hashCut
      }
    });
  }

  const duplicates = [];
  for (const [name, count] of counts.entries()) {
    if (count > 1) {
      duplicates.push({ name, count });
    }
  }
  duplicates.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  return {
    entries: Array.from(entryMap.values()),
    duplicates
  };
}
