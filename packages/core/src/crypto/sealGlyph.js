import { HEX64_REGEX } from '../schemas/payload.js';

/**
 * Derives a deterministic 5x5 horizontally mirrored visual glyph and 4-char code
 * from a 64-hex HMAC seal. Visual equality aid only, not a security primitive.
 * @param {string} seal
 * @returns {{ code: string, grid: boolean[][] }}
 */
export function computeSealGlyph(seal) {
  if (typeof seal !== 'string' || !HEX64_REGEX.test(seal)) {
    throw new Error('seal must be a 64-character lowercase hexadecimal string.');
  }

  const grid = [];
  for (let row = 0; row < 5; row += 1) {
    const byteVal = Number.parseInt(seal.slice(row * 2, row * 2 + 2), 16);
    const c0 = Boolean(byteVal & 0b001);
    const c1 = Boolean(byteVal & 0b010);
    const c2 = Boolean(byteVal & 0b100);
    grid.push([c0, c1, c2, c1, c0]);
  }

  return {
    code: seal.slice(0, 4).toUpperCase(),
    grid
  };
}
