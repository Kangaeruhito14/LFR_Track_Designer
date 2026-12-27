/**
 * The file structure of a PDF: numbered objects, compressed streams, and the table at the end that
 * says where each object starts. What the objects mean is decided elsewhere.
 */

/** One byte per character. PDF syntax itself is plain ASCII. */
export function bytesOf(text: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

/** zlib compression, built into browsers and Node. Null where it is missing: PDF works without it. */
async function deflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer> | null> {
  if (typeof CompressionStream === 'undefined') return null;
  const packed = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(packed).arrayBuffer());
}

export class PdfFile {
  private readonly chunks: Uint8Array<ArrayBuffer>[] = [];
  /** Byte position of each object. Objects are numbered from 1. */
  private readonly starts: number[] = [];
  private size = 0;

  constructor() {
    // The second line holds bytes above 127, which tells mail programs that this is not text.
    this.write('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n');
  }

  private write(data: string | Uint8Array<ArrayBuffer>): void {
    const bytes = typeof data === 'string' ? bytesOf(data) : data;
    this.chunks.push(bytes);
    this.size += bytes.length;
  }

  /** A number for an object that is written later. */
  reserve(): number {
    this.starts.push(-1);
    return this.starts.length;
  }

  object(body: string, id = this.reserve()): number {
    this.starts[id - 1] = this.size;
    this.write(`${id} 0 obj\n${body}\nendobj\n`);
    return id;
  }

  /** `entries` are extra dictionary entries. Data that is already compressed names its filter there. */
  async stream(entries: string, data: Uint8Array<ArrayBuffer>, options: { id?: number; packed?: boolean } = {}): Promise<number> {
    const id = options.id ?? this.reserve();
    const packed = options.packed ? null : await deflate(data);
    const body = packed ?? data;
    this.starts[id - 1] = this.size;
    this.write(`${id} 0 obj\n<< ${entries}${packed ? ' /Filter /FlateDecode' : ''} /Length ${body.length} >>\nstream\n`);
    this.write(body);
    this.write('\nendstream\nendobj\n');
    return id;
  }

  finish(root: number, info: number): Uint8Array<ArrayBuffer> {
    const table = this.size;
    const rows = this.starts.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('');
    const count = this.starts.length + 1;
    this.write(`xref\n0 ${count}\n0000000000 65535 f \n${rows}trailer\n<< /Size ${count} /Root ${root} 0 R /Info ${info} 0 R >>\nstartxref\n${table}\n%%EOF\n`);
    const out = new Uint8Array(this.size);
    let at = 0;
    for (const c of this.chunks) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  }
}
