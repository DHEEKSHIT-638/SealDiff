import { computeKeyCheck, decodeProjectKey, generateProjectKey } from '@sealdiff/core';

/**
 * Tab-memory-only key registry.
 * Never persists keys to localStorage, sessionStorage, IndexedDB, cookies, or URLs.
 */
const keyMemory = new Map();
const listeners = new Set();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeKeyStore(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Generates a fresh 256-bit sdl1_ project key and its project-bound keyCheck verifier.
 * Does not persist the raw key anywhere outside tab memory.
 * @param {string} projectId
 */
export async function generateKeyForProject(projectId) {
  const rawKey = generateProjectKey();
  const keyBytes = decodeProjectKey(rawKey);
  const keyCheck = await computeKeyCheck(keyBytes, projectId);
  return { rawKey, keyBytes, keyCheck };
}

/**
 * Stores an already-verified project key in tab memory only.
 * @param {string} projectId
 * @param {Uint8Array} keyBytes
 */
export function setInMemoryProjectKey(projectId, keyBytes) {
  keyMemory.set(String(projectId), keyBytes);
  notify();
}

/**
 * Decodes a user-pasted key, computes keyCheck locally, and compares with storedKeyCheck.
 * Throws "Wrong project key" on mismatch without sending the key to the server.
 * @param {string} projectId
 * @param {string} pastedKey
 * @param {string} storedKeyCheck
 */
export async function unlockProjectWithKey(projectId, pastedKey, storedKeyCheck) {
  let keyBytes;
  try {
    keyBytes = decodeProjectKey(pastedKey.trim());
  } catch {
    throw new Error('Malformed project key. Expected an sdl1_ key.');
  }

  const candidateCheck = await computeKeyCheck(keyBytes, projectId);
  if (candidateCheck !== storedKeyCheck) {
    throw new Error('Wrong project key');
  }

  keyMemory.set(String(projectId), keyBytes);
  notify();
  return keyBytes;
}

export function getInMemoryProjectKey(projectId) {
  return keyMemory.get(String(projectId)) || null;
}

export function hasInMemoryProjectKey(projectId) {
  return keyMemory.has(String(projectId));
}

export function clearProjectKey(projectId) {
  keyMemory.delete(String(projectId));
  notify();
}

export function clearAllProjectKeys() {
  keyMemory.clear();
  notify();
}
