/**
 * Code 128 barcodes as SVG, readable by any shop scanner.
 * Digits are packed two per symbol (code set C), so a 13-digit barcode stays wide enough
 * to scan on a 38 mm sticker; anything else uses code set B (letters, digits, signs).
 */

// Bar and space widths of the 107 Code 128 symbols (value 0–105, then stop)
const PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];
const START_B = 104;
const START_C = 105;
const TO_B = 100; // switch to code set B, from code set C
const STOP = 106;

/** The symbol values for `text`, check digit included */
function encode(text: string): number[] {
  const values: number[] = [];
  if (/^\d{2,}$/.test(text)) {
    values.push(START_C);
    const even = text.length - (text.length % 2);
    for (let i = 0; i < even; i += 2) values.push(Number(text.slice(i, i + 2)));
    if (even < text.length) values.push(TO_B, text.charCodeAt(even) - 32);
  } else {
    values.push(START_B);
    for (const ch of text) {
      const code = ch.charCodeAt(0);
      // code set B holds printable ASCII; anything else becomes a space
      values.push(code >= 32 && code <= 126 ? code - 32 : 0);
    }
  }
  const check = values.reduce((sum, v, i) => sum + v * (i === 0 ? 1 : i), 0) % 103;
  return [...values, check, STOP];
}

/** Number of narrow modules the barcode takes, quiet zones excluded */
export function barcodeModules(text: string): number {
  return encode(text).reduce((n, v) => n + PATTERNS[v].split('').reduce((s, w) => s + Number(w), 0), 0);
}

/**
 * The barcode as an inline SVG that fills its box; bars are drawn on whole modules with crisp edges,
 * so the printer does not blur them.
 */
export function barcodeSvg(text: string): string {
  const quiet = 10;
  let x = quiet;
  const rects: string[] = [];
  for (const v of encode(text)) {
    PATTERNS[v].split('').forEach((w, i) => {
      const width = Number(w);
      if (i % 2 === 0) rects.push(`<rect x="${x}" y="0" width="${width}" height="1"/>`);
      x += width;
    });
  }
  const total = x + quiet;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} 1" preserveAspectRatio="none" shape-rendering="crispEdges" width="100%" height="100%">${rects.join('')}</svg>`;
}
