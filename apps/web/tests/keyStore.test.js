import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearAllProjectKeys,
  clearProjectKey,
  generateKeyForProject,
  getInMemoryProjectKey,
  hasInMemoryProjectKey,
  setInMemoryProjectKey,
  unlockProjectWithKey
} from '../src/lib/keyStore.js';

describe('@sealdiff/web in-memory keyStore', () => {
  beforeEach(() => {
    clearAllProjectKeys();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('keeps keys exclusively in memory and never writes browser storage or cookies', async () => {
    const projectId = '6760a1b2c3d4e5f60718293a';
    const { rawKey, keyBytes, keyCheck } = await generateKeyForProject(projectId);

    setInMemoryProjectKey(projectId, keyBytes);
    expect(hasInMemoryProjectKey(projectId)).toBe(true);
    expect(getInMemoryProjectKey(projectId)).toEqual(keyBytes);

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe('');

    clearProjectKey(projectId);
    expect(hasInMemoryProjectKey(projectId)).toBe(false);

    // Wrong key rejected locally
    const other = await generateKeyForProject(projectId);
    await expect(unlockProjectWithKey(projectId, other.rawKey, keyCheck)).rejects.toThrow(
      'Wrong project key'
    );
    expect(hasInMemoryProjectKey(projectId)).toBe(false);

    // Correct key unlocks locally
    await unlockProjectWithKey(projectId, rawKey, keyCheck);
    expect(hasInMemoryProjectKey(projectId)).toBe(true);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
