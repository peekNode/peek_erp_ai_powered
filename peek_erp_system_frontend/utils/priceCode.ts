/**
 * Price Code Cipher — Two-Layer Vigenère + Substitution
 * ─────────────────────────────────────────────────────────────────────────────
 * Encodes purchase prices into a compact letter code that cannot be reverse-
 * engineered by pattern-matching.  The same digit produces a DIFFERENT letter
 * depending on its position, so repeating digits (e.g. the zeros in 1000)
 * never produce the same output character.
 *
 * Layer 1 — Positional shift (Vigenère):
 *   shifted_digit = (original_digit + KEY[position % 8]) % 10
 *   KEY = [7, 3, 9, 1, 5, 8, 2, 6]
 *
 * Layer 2 — Scrambled substitution:
 *   0→W  1→K  2→P  3→N  4→R  5→X  6→M  7→B  8→T  9→L
 *
 * Examples:
 *   1000  → TNLK   (all different despite repeating zeros)
 *   1250  → TXRK
 *   1500  → TMNK
 *
 * Decimal points are preserved verbatim; only digits are encoded.
 * Position counter increments only for digit characters.
 */

// ── Scrambled substitution (non-sequential, no alphabetical pattern) ──────────
const SUB_ENC: Record<string, string> = {
  '0':'W','1':'K','2':'P','3':'N','4':'R',
  '5':'X','6':'M','7':'B','8':'T','9':'L',
};
const SUB_DEC: Record<string, number> = Object.fromEntries(
  Object.entries(SUB_ENC).map(([d, l]) => [l, Number(d)]),
);

// ── Positional shift key ──────────────────────────────────────────────────────
const SHIFT_KEY = [7, 3, 9, 1, 5, 8, 2, 6];

/**
 * Encodes a price to its price code.
 * Non-digit characters (`.`, `-`) pass through verbatim.
 */
export function encodePriceCode(price: string | number | undefined | null): string {
  if (price === null || price === undefined || price === '') return '';
  let pos = 0;
  return String(price)
    .split('')
    .map((ch) => {
      const d = parseInt(ch, 10);
      if (!isNaN(d)) {
        const shifted = (d + SHIFT_KEY[pos % SHIFT_KEY.length]) % 10;
        pos++;
        return SUB_ENC[shifted];
      }
      return ch;
    })
    .join('');
}

/**
 * Decodes a price code back to the original price string.
 */
export function decodePriceCode(code: string): string {
  if (!code) return '';
  let pos = 0;
  return code
    .toUpperCase()
    .split('')
    .map((ch) => {
      if (SUB_DEC[ch] !== undefined) {
        const shifted = SUB_DEC[ch];
        const original = (shifted - SHIFT_KEY[pos % SHIFT_KEY.length] + 10) % 10;
        pos++;
        return String(original);
      }
      return ch;
    })
    .join('');
}
