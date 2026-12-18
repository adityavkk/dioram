/**
 * SSR-safe proportional glyph width estimators calibrated to Piazzolla (size-adjust 106%)
 * and Go Mono, so boxes, diamonds, and payload pills size cleanly with zero DOM access.
 */

const NARROW = new Set('iljtfrI1.,:;|\'"! ');
const WIDE = new Set('mwMWGQOD@%#&');

export function serifWidth(text: string, fontSize = 17): number {
  let units = 0;
  for (const ch of text) {
    if (NARROW.has(ch)) units += 0.34;
    else if (WIDE.has(ch)) units += 0.78;
    else if (ch >= 'A' && ch <= 'Z') units += 0.64;
    else units += 0.52;
  }
  return Math.ceil(units * fontSize);
}

export function monoWidth(text: string, fontSize = 12): number {
  return Math.ceil(text.length * fontSize * 0.61);
}

export function pillWidth(label: string, mono = false): number {
  const textW = mono ? monoWidth(label, 11.5) : serifWidth(label, 13);
  return Math.max(38, textW + 20);
}
