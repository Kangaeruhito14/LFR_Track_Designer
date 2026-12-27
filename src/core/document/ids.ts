/** Short random ids. They only have to be unique inside one document, and safe in a file name or key. */
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

export function newId(prefix = ''): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  let id = '';
  for (const b of bytes) id += ALPHABET[b % 36];
  return prefix + id;
}

/** What an id may look like. `/` separates a component from the index of one of its lines. */
/** Never starts with two underscores, so an id can safely be the key of an object. */
export const ID_PATTERN = /^(?!__)[A-Za-z0-9_-]{1,40}(\/[0-9]{1,3})?$/;
