import { describe, expect, it } from 'vitest';
import { deriveFlags, isLocalhostUrlValue, isPlaceholderValue } from '../src/index.js';

describe('@sealdiff/core flags', () => {
  it('detects empty flag accurately', () => {
    expect(deriveFlags({ name: 'A', value: '' }).empty).toBe(true);
    expect(deriveFlags({ name: 'A', value: ' ' }).empty).toBe(false);
  });

  it('detects conservative placeholder patterns without over-matching', () => {
    for (const sample of [
      'changeme',
      'CHANGE_ME',
      'todo',
      'xxx',
      'replace_me',
      'your_api_key',
      '<YOUR_SECRET_HERE>'
    ]) {
      expect(isPlaceholderValue(sample)).toBe(true);
    }

    for (const nonPlaceholder of ['production-token-abc', 'yourcompany.example', 'x', 'my_todo_app']) {
      expect(isPlaceholderValue(nonPlaceholder)).toBe(false);
    }
  });

  it('detects localhost and loopback URLs without broad substring false positives', () => {
    for (const loopback of [
      'http://localhost:4000',
      'https://127.0.0.1:8443/callback',
      'http://[::1]:3000',
      'mongodb://127.0.0.1:27017/sealdiff',
      'postgres://user:pass@localhost:5432/app',
      'localhost:5173'
    ]) {
      expect(isLocalhostUrlValue(loopback)).toBe(true);
    }

    for (const nonLoopback of [
      'https://api.sealdiff.example',
      'https://localhost-proxy.sealdiff.example',
      'https://api.sealdiff.example/localhost',
      'not-a-url'
    ]) {
      expect(isLocalhostUrlValue(nonLoopback)).toBe(false);
    }
  });

  it('carries through whitespace and hashCut local source metadata', () => {
    const flags = deriveFlags(
      { name: 'TOKEN', value: ' abc ' },
      { whitespace: true, hashCut: true }
    );
    expect(flags).toEqual({
      empty: false,
      placeholder: false,
      localhost: false,
      whitespace: true,
      hashCut: true
    });
  });
});
