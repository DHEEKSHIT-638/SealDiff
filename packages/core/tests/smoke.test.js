import { describe, expect, it } from 'vitest';
import { CRYPTO_PROTOCOL_VERSION, SEALDIFF_CORE_VERSION } from '../src/index.js';

describe('@sealdiff/core skeleton', () => {
  it('exports protocol and package metadata', () => {
    expect(SEALDIFF_CORE_VERSION).toBe('0.1.0');
    expect(CRYPTO_PROTOCOL_VERSION).toBe('v1');
  });
});
