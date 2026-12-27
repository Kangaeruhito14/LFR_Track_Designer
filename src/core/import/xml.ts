/**
 * Reads XML into plain objects.
 *
 * Written by hand for two reasons: it works without a browser, and it cannot be tricked. It knows no
 * entities except the five of XML itself, never loads anything, and never runs anything.
 */
export interface XmlNode {
  readonly name: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly children: readonly XmlNode[];
  /** Text directly inside this element. */
  readonly text: string;
}

const NAMED: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decode = (text: string): string =>
  text.replace(/&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-z]{2,4});/g, (whole, name: string) => {
    if (name[0] !== '#') return Object.hasOwn(NAMED, name) ? NAMED[name] : whole;
    const code = name[1] === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : '';
  });

const MOST_NODES = 200_000;
const DEEPEST = 200;

/** Returns the outermost element, or null when the text is not XML. */
export function parseXml(source: string): XmlNode | null {
  interface Open { name: string; attributes: Map<string, string>; children: XmlNode[]; text: string }
  const top: Open = { name: '', attributes: new Map(), children: [], text: '' };
  const stack: Open[] = [top];
  let count = 0;
  let i = 0;
  while (i < source.length) {
    const open = source.indexOf('<', i);
    const here = stack[stack.length - 1];
    if (open < 0) break;
    if (open > i && stack.length > 1) here.text += decode(source.slice(i, open));
    if (source.startsWith('<!--', open)) {
      const end = source.indexOf('-->', open + 4);
      if (end < 0) break;
      i = end + 3;
    } else if (source.startsWith('<![CDATA[', open)) {
      const end = source.indexOf(']]>', open + 9);
      if (end < 0) break;
      here.text += source.slice(open + 9, end);
      i = end + 3;
    } else if (source.startsWith('<!', open)) {
      // A document type. It can hold definitions in square brackets, which are skipped, not read.
      const close = source.indexOf('>', open);
      const bracket = source.indexOf('[', open);
      const end = bracket >= 0 && bracket < close ? source.indexOf(']', bracket) : open;
      const after = end < 0 ? -1 : source.indexOf('>', end);
      if (after < 0) return null;
      i = after + 1;
    } else if (source.startsWith('<?', open)) {
      const end = source.indexOf('?>', open);
      if (end < 0) return null;
      i = end + 2;
    } else if (source[open + 1] === '/') {
      const end = source.indexOf('>', open);
      if (end < 0) return null;
      if (stack.length > 1) stack.pop();
      i = end + 1;
    } else {
      const name = /^[A-Za-z_][\w:.-]*/.exec(source.slice(open + 1, open + 80))?.[0];
      if (!name || ++count > MOST_NODES || stack.length > DEEPEST) return null;
      const node: Open = { name: name.replace(/^svg:/, ''), attributes: new Map(), children: [], text: '' };
      i = open + 1 + name.length;
      for (;;) {
        while (/\s/.test(source[i] ?? '')) i++;
        if (source[i] === '>' || source.startsWith('/>', i)) break;
        const equals = source.indexOf('=', i);
        if (equals < 0) return null;
        const key = source.slice(i, equals).trim();
        let q = equals + 1;
        while (/\s/.test(source[q] ?? '')) q++;
        const quote = source[q];
        const end = quote === '"' || quote === "'" ? source.indexOf(quote, q + 1) : -1;
        if (end < 0 || !/^[\w:.-]{1,100}$/.test(key)) return null;
        node.attributes.set(key, decode(source.slice(q + 1, end)));
        i = end + 1;
      }
      here.children.push(node);
      if (source[i] === '>') {
        stack.push(node);
        i++;
      } else i += 2;
    }
  }
  return top.children[0] ?? null;
}
