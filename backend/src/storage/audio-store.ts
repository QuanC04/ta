import { Injectable, NotFoundException } from '@nestjs/common';
import { LocalDisk, S3Disk, StorageDisk, type StorageDownload, StorageFileNotFoundError } from '@nestjs/storage';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

/** How long a signed link to an MP3 in the bucket works: a whole study session. */
export const AUDIO_LINK_TTL = '12h';
/** Stored with each MP3, and sent with it by R2 and by the API. */
export const AUDIO_CACHE_CONTROL = 'private, max-age=3600';
/** The browser may reuse a signed link this long, well inside AUDIO_LINK_TTL. */
export const AUDIO_LINK_CACHE_CONTROL = 'private, max-age=3600';

/**
 * The tracks' MP3 files on the configured disk (an R2 bucket or a local folder), by key.
 * Missing files are a NotFoundException.
 */
@Injectable()
export class AudioStore {
  constructor(private readonly disk: StorageDisk) {}

  /** True when the files live in a bucket the browser downloads from itself, with signed links. */
  get remote(): boolean {
    return this.disk instanceof S3Disk;
  }

  /** Stores the file at `path` (an upload on this machine) under `key`. */
  async save(key: string, path: string, size: number): Promise<void> {
    await this.disk.put(key, createReadStream(path), {
      contentType: 'audio/mpeg',
      contentLength: size,
      cacheControl: AUDIO_CACHE_CONTROL,
    });
  }

  exists(key: string): Promise<boolean> {
    return this.disk.exists(key);
  }

  /** Deleting a file that is already gone is not an error. */
  async remove(key: string): Promise<void> {
    await this.disk.delete(key);
  }

  /** SHA-256 of the stored bytes. */
  async sha256(key: string): Promise<string> {
    const { body } = await this.open(key);
    const hash = createHash('sha256');
    for await (const chunk of body) hash.update(chunk as Buffer);
    return hash.digest('hex');
  }

  /** A signed link the browser can download the file from, or undefined when the API serves it itself. */
  async link(key: string): Promise<string | undefined> {
    if (!this.remote) return undefined;
    return this.disk.signedUrl(key, { expiresIn: AUDIO_LINK_TTL });
  }

  /**
   * Runs `use` with the file as a path on this machine (for tools such as Whisper): the file
   * itself on a local disk, otherwise a temporary copy that is removed afterwards.
   */
  async withLocalFile<T>(key: string, use: (path: string) => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (this.disk instanceof LocalDisk) {
      if (!(await this.disk.exists(key))) throw missing();
      return use(this.disk.path(key));
    }
    const dir = await mkdtemp(join(tmpdir(), 'ta-audio-'));
    try {
      const path = join(dir, 'audio.mp3');
      const { body } = await this.open(key, signal);
      await pipeline(body, createWriteStream(path), { signal });
      return await use(path);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  private async open(key: string, signal?: AbortSignal): Promise<StorageDownload> {
    try {
      return await this.disk.get(key, { signal });
    } catch (error) {
      if (error instanceof StorageFileNotFoundError) throw missing();
      throw error;
    }
  }
}

const missing = () => new NotFoundException('Audio file is missing');
