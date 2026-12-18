import { computeSealGlyph } from '@sealdiff/core';
import styles from './SealGlyph.module.css';

/**
 * Deterministic 5x5 mirrored seal glyph + 4-character hex code.
 * Visual equality aid only; never a security primitive.
 */
export function SealGlyph({ seal }) {
  if (!seal) return null;
  const { code, grid } = computeSealGlyph(seal);

  return (
    <span
      className={styles.wrapper}
      title={`Seal visual aid ${code} (full HMAC digest matches identical values in this project)`}
    >
      <svg
        className={styles.svg}
        width="24"
        height="24"
        viewBox="0 0 5 5"
        role="img"
        aria-label={`Seal pattern ${code}`}
      >
        {grid.map((row, y) =>
          row.map((filled, x) =>
            filled ? (
              <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#1d4ed8" />
            ) : null
          )
        )}
      </svg>
      <span className={styles.code}>{code}</span>
    </span>
  );
}
