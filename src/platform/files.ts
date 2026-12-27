/** Files in and out of the browser. */

/** A name that every system accepts. */
export function fileName(title: string, extension: string): string {
  const base = title.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80);
  // Windows reserves these names, whatever follows the dot.
  const safe = /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base) ? `${base} track` : base;
  return `${safe || 'Track'}.${extension}`;
}

export function download(data: Blob | string | Uint8Array<ArrayBuffer>, name: string, type: string): void {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  // Give the browser time to start before the address stops working.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Opens the system's file dialog. Empty when the person closes it. */
export function pickFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.addEventListener('change', () => resolve([...(input.files ?? [])]), { once: true });
    input.addEventListener('cancel', () => resolve([]), { once: true });
    input.click();
  });
}

/** The same for a single file. Null when the person closes it. */
export const pickFile = async (accept: string): Promise<File | null> => (await pickFiles(accept, false))[0] ?? null;

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
