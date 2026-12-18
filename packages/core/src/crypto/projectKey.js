export const PROJECT_KEY_PREFIX = 'sdl1_';
export const PROJECT_KEY_BYTE_LENGTH = 32;
const KEY_BODY_REGEX = /^[A-Za-z0-9_-]{43}$/;

/**
 * Encodes a 32-byte Uint8Array into unpadded Base64URL.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function encodeBase64Url(bytes) {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('Expected Uint8Array');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Decodes unpadded Base64URL into a Uint8Array without allowing padding or whitespace.
 * @param {string} base64Url
 * @returns {Uint8Array}
 */
function decodeBase64UrlStrict(base64Url) {
  const standard = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (standard.length % 4)) % 4;
  const padded = standard + '='.repeat(padLen);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Generates a fresh 256-bit random project key prefixed with `sdl1_`.
 * Uses Web Crypto `crypto.getRandomValues` (available in browsers and Node 24).
 * @returns {string}
 */
export function generateProjectKey() {
  const bytes = new Uint8Array(PROJECT_KEY_BYTE_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  return `${PROJECT_KEY_PREFIX}${encodeBase64Url(bytes)}`;
}

/**
 * Validates and decodes a `sdl1_` prefixed unpadded Base64URL 32-byte project key.
 * Never includes the raw key string in thrown error messages.
 * @param {string} prefixedBase64UrlKey
 * @returns {Uint8Array}
 */
export function decodeProjectKey(prefixedBase64UrlKey) {
  if (typeof prefixedBase64UrlKey !== 'string') {
    throw new Error('Project key must be a string.');
  }

  if (!prefixedBase64UrlKey.startsWith(PROJECT_KEY_PREFIX)) {
    throw new Error('Unsupported or missing project key prefix.');
  }

  const body = prefixedBase64UrlKey.slice(PROJECT_KEY_PREFIX.length);
  if (!KEY_BODY_REGEX.test(body)) {
    throw new Error('Project key must be an unpadded 32-byte Base64URL token.');
  }

  const decoded = decodeBase64UrlStrict(body);
  if (decoded.length !== PROJECT_KEY_BYTE_LENGTH) {
    throw new Error('Project key must decode to exactly 32 bytes.');
  }

  // Enforce canonical encoding (trailing unused bits must be zero).
  if (encodeBase64Url(decoded) !== body) {
    throw new Error('Project key contains non-canonical Base64URL encoding.');
  }

  return decoded;
}
