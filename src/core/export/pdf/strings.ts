/** Text in PDF files. The built-in fonts know the letters of Western Europe and nothing else. */

/** Windows-1252, bytes 0x80 to 0x9f. The rest of the upper half is the same as Unicode. */
const UPPER = '€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ';

/** One byte per letter, or null when a letter is missing from the built-in fonts. */
export function toWinAnsi(text: string): string | null {
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if ((code >= 32 && code <= 126) || (code >= 0xa0 && code <= 0xff)) out += char;
    else if (char === '−') out += '-';
    else {
      const i = UPPER.indexOf(char);
      if (i < 0 || code === 0) return null;
      out += String.fromCharCode(0x80 + i);
    }
  }
  return out;
}

/** A string in brackets, as page contents use it. Expects one byte per letter. */
export const literal = (text: string): string =>
  `(${text.replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7e]/g, (c) => `\\${c.charCodeAt(0).toString(8).padStart(3, '0')}`)})`;

/** A string for titles and labels, in any script: UTF-16 written as hexadecimal digits. */
export function unicodeString(text: string): string {
  let hex = 'FEFF';
  for (let i = 0; i < text.length; i++) hex += text.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  return `<${hex}>`;
}
