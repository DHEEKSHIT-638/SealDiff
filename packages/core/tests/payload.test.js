import { describe, expect, it } from 'vitest';
import { FORBIDDEN_PAYLOAD_FIELDS, buildSafeSnapshotPayload } from '../src/index.js';

const validSeal = 'a'.repeat(64);
const validFlags = {
  empty: false,
  placeholder: false,
  localhost: false,
  whitespace: false,
  hashCut: false
};

describe('@sealdiff/core safe payload builder', () => {
  it('constructs strict safe snapshot payload stripping non-allowed properties', () => {
    const payload = buildSafeSnapshotPayload(
      [{ name: 'API_URL', seal: validSeal, flags: validFlags }],
      [{ name: 'API_URL', count: 2 }],
      'cli'
    );
    expect(payload).toEqual({
      source: 'cli',
      entries: [{ name: 'API_URL', seal: validSeal, flags: validFlags }],
      duplicates: [{ name: 'API_URL', count: 2 }]
    });
  });

  it('rejects every forbidden raw-value/file/key field on entries', () => {
    for (const field of FORBIDDEN_PAYLOAD_FIELDS) {
      expect(() =>
        buildSafeSnapshotPayload(
          [{ name: 'API_URL', seal: validSeal, flags: validFlags, [field]: 'forbidden' }],
          [],
          'browser'
        )
      ).toThrow(/Forbidden field/);
    }
  });

  it('rejects invalid sources, malformed seals, duplicate entry names, and oversized arrays', () => {
    expect(() => buildSafeSnapshotPayload([], [], 'ftp')).toThrow();
    expect(() =>
      buildSafeSnapshotPayload([{ name: 'API_URL', seal: 'short', flags: validFlags }])
    ).toThrow();
    expect(() =>
      buildSafeSnapshotPayload([
        { name: 'API_URL', seal: validSeal, flags: validFlags },
        { name: 'API_URL', seal: validSeal, flags: validFlags }
      ])
    ).toThrow(/Duplicate entry/);
    const over300 = Array.from({ length: 301 }, (_, i) => ({
      name: `VAR_${i}`,
      seal: validSeal,
      flags: validFlags
    }));
    expect(() => buildSafeSnapshotPayload(over300)).toThrow(/300/);
  });
});
