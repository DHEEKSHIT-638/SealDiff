const EXACT_PLACEHOLDERS = new Set([
  'changeme',
  'change_me',
  'todo',
  'xxx',
  'replace_me'
]);

const YOUR_PLACEHOLDER_REGEX = /^your_[a-z0-9_]+$/;
const ANGLE_PLACEHOLDER_REGEX = /^<[^>\r\n]{1,64}>$/;

const URL_SCHEME_REGEX = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
const BARE_LOOPBACK_HOST_REGEX = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?(?:\/.*)?$/i;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/**
 * Checks whether a parsed value matches conservative placeholder conventions.
 * @param {string} value
 * @returns {boolean}
 */
export function isPlaceholderValue(value) {
  const normalized = value.trim().toLowerCase();
  if (normalized.length === 0) return false;
  if (EXACT_PLACEHOLDERS.has(normalized)) return true;
  if (YOUR_PLACEHOLDER_REGEX.test(normalized)) return true;
  if (ANGLE_PLACEHOLDER_REGEX.test(normalized)) return true;
  return false;
}

/**
 * Checks whether a URL-like value resolves to localhost, 127.0.0.1, or ::1.
 * Avoids broad substring matches against unrelated hostnames.
 * @param {string} value
 * @returns {boolean}
 */
export function isLocalhostUrlValue(value) {
  const trimmed = value.trim();
  if (!trimmed) return false;

  let candidateUrl;
  if (URL_SCHEME_REGEX.test(trimmed)) {
    candidateUrl = trimmed;
  } else if (BARE_LOOPBACK_HOST_REGEX.test(trimmed)) {
    candidateUrl = `http://${trimmed}`;
  } else {
    return false;
  }

  try {
    const parsed = new URL(candidateUrl);
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    return LOOPBACK_HOSTS.has(hostname);
  } catch {
    return false;
  }
}

/**
 * Derives the five approved client-attested boolean flags locally.
 * @param {{ name: string, value: string, localSourceMetadata?: { whitespace?: boolean, hashCut?: boolean } }} entry
 * @param {{ whitespace?: boolean, hashCut?: boolean }} [localSourceMetadata]
 * @returns {{ empty: boolean, placeholder: boolean, localhost: boolean, whitespace: boolean, hashCut: boolean }}
 */
export function deriveFlags(entry, localSourceMetadata = entry?.localSourceMetadata) {
  const parsedValue = typeof entry?.value === 'string' ? entry.value : '';
  return {
    empty: parsedValue.length === 0,
    placeholder: isPlaceholderValue(parsedValue),
    localhost: isLocalhostUrlValue(parsedValue),
    whitespace: Boolean(localSourceMetadata?.whitespace),
    hashCut: Boolean(localSourceMetadata?.hashCut)
  };
}
