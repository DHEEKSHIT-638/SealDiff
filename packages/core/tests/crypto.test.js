import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  PROJECT_KEY_BYTE_LENGTH,
  PROJECT_KEY_PREFIX,
  computeKeyCheck,
  computeSeal,
  computeSealGlyph,
  decodeProjectKey,
  encodeBase64Url,
  generateProjectKey
} from '../src/index.js';

describe('@sealdiff/core crypto', () => {
  // Deterministic 32-byte synthetic vector: bytes 0x00..0x1f
  const VECTOR_BYTES = Uint8Array.from({ length: 32 }, (_, i) => i);
  const VECTOR_KEY = `${PROJECT_KEY_PREFIX}${encodeBase64Url(VECTOR_BYTES)}`;
  const PROJECT_ID = '6760a1b2c3d4e5f60718293a';

  it('generates and decodes 32-byte sdl1_ project keys', () => {
    const generated = generateProjectKey();
    expect(generated.startsWith('sdl1_')).toBe(true);
    expect(generated.length).toBe(48);

    const decoded = decodeProjectKey(generated);
    expect(decoded).toBeInstanceOf(Uint8Array);
    expect(decoded.length).toBe(PROJECT_KEY_BYTE_LENGTH);
    expect(`${PROJECT_KEY_PREFIX}${encodeBase64Url(decoded)}`).toBe(generated);
  });

  it('rejects malformed, padded, wrong-prefix, wrong-length, and non-canonical keys', () => {
    expect(() => decodeProjectKey(12345)).toThrow();
    expect(() => decodeProjectKey('bad1_' + VECTOR_KEY.slice(5))).toThrow();
    expect(() => decodeProjectKey(`${VECTOR_KEY}=`)).toThrow();
    expect(() => decodeProjectKey(VECTOR_KEY.slice(0, -2))).toThrow();
    expect(() => decodeProjectKey(`sdl1_${'A'.repeat(42)}B`)).toThrow(/non-canonical/i);
    expect(() => decodeProjectKey(`sdl1_${' '.repeat(43)}`)).toThrow();
  });

  it('matches node:crypto createHmac byte-for-byte for keyCheck known vector', async () => {
    const keyBytes = decodeProjectKey(VECTOR_KEY);
    const webCryptoCheck = await computeKeyCheck(keyBytes, PROJECT_ID);

    const expectedNodeCheck = createHmac('sha256', keyBytes)
      .update(Buffer.from(`sealdiff:v1:keycheck\0${PROJECT_ID}`, 'utf8'))
      .digest('hex');

    expect(webCryptoCheck).toMatch(/^[0-9a-f]{64}$/);
    expect(webCryptoCheck).toBe(expectedNodeCheck);
  });

  it('matches node:crypto createHmac byte-for-byte for value seal known vector', async () => {
    const keyBytes = decodeProjectKey(VECTOR_KEY);
    const variableName = 'JWT_SECRET';
    const rawValue = '  canary-sealdiff-jwt-9f31  ';

    const webCryptoSeal = await computeSeal(keyBytes, PROJECT_ID, variableName, rawValue);
    const expectedNodeSeal = createHmac('sha256', keyBytes)
      .update(Buffer.from(`sealdiff:v1:value\0${PROJECT_ID}\0${variableName}\0${rawValue}`, 'utf8'))
      .digest('hex');

    expect(webCryptoSeal).toMatch(/^[0-9a-f]{64}$/);
    expect(webCryptoSeal).toBe(expectedNodeSeal);

    // Must not trim or normalize values before HMAC
    const trimmedSeal = await computeSeal(keyBytes, PROJECT_ID, variableName, rawValue.trim());
    expect(webCryptoSeal).not.toBe(trimmedSeal);
  });

  it('produces distinct seals when projectId or variableName changes for the same value', async () => {
    const keyBytes = decodeProjectKey(VECTOR_KEY);
    const value = 'shared-synthetic-value';

    const sealA = await computeSeal(keyBytes, PROJECT_ID, 'API_KEY', value);
    const sealDiffVar = await computeSeal(keyBytes, PROJECT_ID, 'OTHER_KEY', value);
    const sealDiffProject = await computeSeal(keyBytes, '6760a1b2c3d4e5f60718293b', 'API_KEY', value);

    expect(sealA).not.toBe(sealDiffVar);
    expect(sealA).not.toBe(sealDiffProject);
  });

  it('validates computeKeyCheck and computeSeal inputs strictly', async () => {
    const keyBytes = decodeProjectKey(VECTOR_KEY);
    await expect(computeKeyCheck(new Uint8Array(16), PROJECT_ID)).rejects.toThrow();
    await expect(computeKeyCheck(keyBytes, '')).rejects.toThrow();
    await expect(computeSeal(keyBytes, '', 'FOO', 'bar')).rejects.toThrow();
    await expect(computeSeal(keyBytes, PROJECT_ID, '123_BAD', 'bar')).rejects.toThrow();
    await expect(computeSeal(keyBytes, PROJECT_ID, 'FOO', 42)).rejects.toThrow();
  });

  it('derives deterministic horizontally mirrored 5x5 seal glyph and 4-char code', () => {
    const seal = 'a1b2c3d4e5'.padEnd(64, '0');
    const glyph = computeSealGlyph(seal);
    expect(glyph.code).toBe('A1B2');
    expect(glyph.grid).toHaveLength(5);
    for (const row of glyph.grid) {
      expect(row).toHaveLength(5);
      expect(row[0]).toBe(row[4]);
      expect(row[1]).toBe(row[3]);
    }
    expect(computeSealGlyph(seal)).toEqual(glyph);
    expect(() => computeSealGlyph('not-hex')).toThrow();
  });
});
