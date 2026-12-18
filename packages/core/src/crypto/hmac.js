import { PROJECT_KEY_BYTE_LENGTH } from './projectKey.js';
import { VARIABLE_NAME_REGEX } from '../schemas/payload.js';

export const CRYPTO_PROTOCOL_VERSION = 'v1';

const textEncoder = new TextEncoder();

/**
 * Converts an ArrayBuffer or Uint8Array to lowercase hexadecimal.
 * @param {ArrayBuffer | Uint8Array} buffer
 * @returns {string}
 */
export function bytesToHex(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Signs a UTF-8 message with HMAC-SHA-256 via Web Crypto (`crypto.subtle`).
 * Identical across modern browsers and Node 24 LTS.
 * @param {Uint8Array} projectKeyBytes
 * @param {string} message
 * @returns {Promise<string>} 64-character lowercase hex digest
 */
async function hmacSha256Hex(projectKeyBytes, message) {
  if (!(projectKeyBytes instanceof Uint8Array) || projectKeyBytes.length !== PROJECT_KEY_BYTE_LENGTH) {
    throw new Error('Project key bytes must be a 32-byte Uint8Array.');
  }

  const cryptoKey = await globalThis.crypto.subtle.importKey(
    'raw',
    projectKeyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await globalThis.crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    textEncoder.encode(message)
  );

  return bytesToHex(signature);
}

/**
 * Computes the project-bound one-time key-check verifier.
 * Message format: UTF8("sealdiff:v1:keycheck\0" + projectId)
 * @param {Uint8Array} projectKeyBytes
 * @param {string} projectId
 * @returns {Promise<string>} 64-character lowercase hex
 */
export async function computeKeyCheck(projectKeyBytes, projectId) {
  if (typeof projectId !== 'string' || projectId.length === 0) {
    throw new Error('projectId is required for key-check computation.');
  }
  const message = `sealdiff:${CRYPTO_PROTOCOL_VERSION}:keycheck\0${projectId}`;
  return hmacSha256Hex(projectKeyBytes, message);
}

/**
 * Computes a project-scoped and variable-scoped value seal.
 * Message format: UTF8("sealdiff:v1:value\0" + projectId + "\0" + variableName + "\0" + parsedValue)
 * @param {Uint8Array} projectKeyBytes
 * @param {string} projectId
 * @param {string} variableName
 * @param {string} parsedValue
 * @returns {Promise<string>} 64-character lowercase hex
 */
export async function computeSeal(projectKeyBytes, projectId, variableName, parsedValue) {
  if (typeof projectId !== 'string' || projectId.length === 0) {
    throw new Error('projectId is required for seal computation.');
  }
  if (typeof variableName !== 'string' || !VARIABLE_NAME_REGEX.test(variableName)) {
    throw new Error('variableName must match ^[A-Za-z_][A-Za-z0-9_]{0,127}$.');
  }
  if (typeof parsedValue !== 'string') {
    throw new TypeError('parsedValue must be a string.');
  }

  const message = `sealdiff:${CRYPTO_PROTOCOL_VERSION}:value\0${projectId}\0${variableName}\0${parsedValue}`;
  return hmacSha256Hex(projectKeyBytes, message);
}
