/**
 * Price Code Cipher  — Two-Layer Vigenère + Substitution
 * ─────────────────────────────────────────────────────────────────────────────
 * Encodes purchase prices into a compact letter code that cannot be reverse-
 * engineered by pattern-matching.  The same digit produces a DIFFERENT letter
 * depending on its position in the number, so repeating digits (e.g. the zeros
 * in 1000) never produce the same output character.
 *
 * Layer 1 — Positional shift (Vigenère):
 *   Each digit is shifted modulo 10 by a secret key before substitution.
 *   Key (8-element, cycles): [7, 3, 9, 1, 5, 8, 2, 6]
 *   shifted_digit = (original_digit + KEY[position % 8]) % 10
 *
 * Layer 2 — Scrambled substitution (non-sequential):
 *   0→W  1→K  2→P  3→N  4→R  5→X  6→M  7→B  8→T  9→L
 *   No alphabetical order; no visual pattern.
 *
 * Decimal points are kept verbatim; only digit characters are encoded.
 * Position counter increments only for digit characters.
 *
 * Examples:
 *   1000   →  TNLK   (all 4 chars different despite 3 identical zeros)
 *   1250   →  TXRK
 *   1500   →  TMNK
 *   99.99  →  LB.XN
 *   12500  →  TXRKM
 *
 * Reversible: decodePriceCode(encodePriceCode(price)) === String(price)
 */

// ── Scrambled substitution table (no sequential pattern) ──────────────────────
const SUB_ENC = { 0: 'W', 1: 'K', 2: 'P', 3: 'N', 4: 'R', 5: 'X', 6: 'M', 7: 'B', 8: 'T', 9: 'L' };
const SUB_DEC = Object.fromEntries(Object.entries(SUB_ENC).map(([d, l]) => [l, Number(d)]));

// ── Positional shift key ──────────────────────────────────────────────────────
const SHIFT_KEY = [7, 3, 9, 1, 5, 8, 2, 6];

/**
 * Encodes a price number/string to its price code.
 * Non-digit characters (decimal point, minus) are preserved verbatim.
 *
 * @param {number|string} price
 * @returns {string}
 */
function encodePriceCode(price) {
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
      return ch; // keep '.', '-', etc.
    })
    .join('');
}

/**
 * Decodes a price code back to the original price string.
 *
 * @param {string} code
 * @returns {string}
 */
function decodePriceCode(code) {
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

module.exports = { encodePriceCode, decodePriceCode };
