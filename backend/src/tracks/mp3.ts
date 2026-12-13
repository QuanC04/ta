import { open } from 'node:fs/promises';

/**
 * True when the bytes look like an MP3: an ID3v2 tag ("ID3") or an MPEG audio
 * frame sync (11 set bits) with a valid layer.
 */
export function looksLikeMp3(head: Uint8Array): boolean {
  if (head.length >= 3 && head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) {
    return true; // "ID3"
  }
  if (head.length >= 2 && head[0] === 0xff && (head[1] & 0xe0) === 0xe0) {
    const layer = (head[1] >> 1) & 0x03;
    return layer !== 0; // 00 is reserved
  }
  return false;
}

/** Reads the first bytes of a file on disk and checks them with looksLikeMp3. */
export async function fileLooksLikeMp3(path: string): Promise<boolean> {
  const handle = await open(path, 'r');
  try {
    const buffer = new Uint8Array(4);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return looksLikeMp3(buffer.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}

/** Title from an uploaded file name: no extension, underscores as spaces. */
export function titleFromFileName(originalName: string): string {
  const base = originalName.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  return (base || 'Untitled').slice(0, 255);
}
