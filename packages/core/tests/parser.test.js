import dotenv from 'dotenv';
import { describe, expect, it } from 'vitest';
import { EnvParseError, MAX_FILE_BYTES, MAX_LINE_LENGTH, parseEnv } from '../src/index.js';

describe('@sealdiff/core parser', () => {
  it('matches dotenv.parse across a synthetic edge-case corpus', () => {
    const corpus = [
      '\uFEFF# Leading BOM and comment',
      'PLAIN=hello-world',
      'export EXPORTED_KEY=exported-val',
      'SPACED = trimmed_unquoted  ',
      'COLON_STYLE: colon-val',
      'EMPTY_VAL=',
      'SINGLE_QUOTED=\'keeps \\n literal and # hash\'',
      'DOUBLE_QUOTED="expands\\nnewline and\\rreturn and keeps # hash"',
      'BACKTICK_QUOTED=`backtick # value`',
      'QUOTED_SPACES="  padded secret  "',
      'INLINE_COMMENT=actual_value # trailing comment',
      'MULTILINE_DOUBLE="line1',
      'line2',
      'line3"',
      "MULTILINE_SINGLE='single1\nsingle2'",
      'DUP_KEY=first_value',
      'DUP_KEY=second_value'
    ].join('\r\n');

    const expectedDotenv = dotenv.parse(corpus);
    const result = parseEnv(corpus);

    const parsedRecord = Object.fromEntries(result.entries.map((e) => [e.name, e.value]));
    expect(parsedRecord).toEqual(expectedDotenv);
    expect(result.duplicates).toEqual([{ name: 'DUP_KEY', count: 2 }]);

    const byName = new Map(result.entries.map((e) => [e.name, e]));
    expect(byName.get('QUOTED_SPACES').localSourceMetadata.whitespace).toBe(true);
    expect(byName.get('SINGLE_QUOTED').localSourceMetadata.whitespace).toBe(false);
    expect(byName.get('INLINE_COMMENT').localSourceMetadata.hashCut).toBe(true);
    expect(byName.get('DOUBLE_QUOTED').localSourceMetadata.hashCut).toBe(false);
  });

  it('tracks multiple duplicate occurrences and accepts UTF-8 Uint8Array input', () => {
    const raw = Buffer.from('A=1\nB=2\nA=3\nA=4\n', 'utf8');
    const result = parseEnv(new Uint8Array(raw));
    expect(result.entries.find((e) => e.name === 'A').value).toBe('4');
    expect(result.duplicates).toEqual([{ name: 'A', count: 3 }]);
  });

  it('reports line-number-only errors without leaking raw secret lines or values', () => {
    const secret = 'canary-super-secret-do-not-leak';

    try {
      parseEnv(`VALID=1\n123_BAD=${secret}\n`);
      expect.unreachable('Expected parse error');
    } catch (err) {
      expect(err).toBeInstanceOf(EnvParseError);
      expect(err.line).toBe(2);
      expect(err.message).toContain('Line 2');
      expect(err.message).not.toContain(secret);
      expect(err.message).not.toContain('123_BAD');
    }

    try {
      parseEnv(`UNCLOSED="${secret}`);
      expect.unreachable('Expected parse error');
    } catch (err) {
      expect(err).toBeInstanceOf(EnvParseError);
      expect(err.line).toBe(1);
      expect(err.message).not.toContain(secret);
    }

    expect(() => parseEnv('NO_SEPARATOR_HERE')).toThrow(/Line 1/);
    expect(() => parseEnv('FOO="ok" trailing')).toThrow(/Line 1/);
  });

  it('enforces file size, line length, value size, and variable count limits', () => {
    expect(() => parseEnv('A=' + 'x'.repeat(MAX_FILE_BYTES))).toThrow(/maximum file size/i);
    expect(() => parseEnv('A=' + 'x'.repeat(MAX_LINE_LENGTH))).toThrow(/Line 1/);
    expect(() => parseEnv('A="' + 'x'.repeat(8193) + '"')).toThrow(/maximum length/i);

    const tooMany = Array.from({ length: 301 }, (_, i) => `VAR_${i}=val_${i}`).join('\n');
    expect(() => parseEnv(tooMany)).toThrow(/300/);
  });
});
