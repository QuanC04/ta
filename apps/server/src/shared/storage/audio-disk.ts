import { LocalDisk, S3Disk, type StorageDisk } from '@nestjs/storage';
import { mkdirSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Env } from '../../configs/env.js';

export type AudioDiskSettings = Pick<
  Env,
  'UPLOAD_DIR' | 'R2_ACCOUNT_ID' | 'R2_ACCESS_KEY_ID' | 'R2_SECRET_ACCESS_KEY' | 'R2_BUCKET'
>;

/** True when the R2 bucket is configured (env validation refuses a half-filled set). */
export function usesR2(settings: Partial<AudioDiskSettings>): boolean {
  return Boolean(settings.R2_BUCKET);
}

/**
 * The MP3s still on this machine when they live in R2: the ones uploaded before the bucket was set
 * up, until scripts/update.ps1 copies them (or for good, if it never ran). null without R2.
 */
export function createLocalCopyDisk(settings: AudioDiskSettings): LocalDisk | null {
  if (!usesR2(settings)) return null;
  const root = resolve(process.cwd(), settings.UPLOAD_DIR);
  mkdirSync(root, { recursive: true });
  return new LocalDisk({ root: realpathSync.native(root) });
}

/**
 * Where the MP3s live: the Cloudflare R2 bucket when it is configured, otherwise UPLOAD_DIR
 * (relative to apps/server/) on this machine. Keys are the tracks' `fileName`s in both.
 */
export function createAudioDisk(settings: AudioDiskSettings): StorageDisk {
  if (usesR2(settings)) {
    return new S3Disk({
      endpoint: `https://${settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      region: 'auto',
      bucket: settings.R2_BUCKET,
      credentials: {
        accessKeyId: settings.R2_ACCESS_KEY_ID,
        secretAccessKey: settings.R2_SECRET_ACCESS_KEY,
      },
      timeout: '60s',
    });
  }
  const root = resolve(process.cwd(), settings.UPLOAD_DIR);
  mkdirSync(root, { recursive: true });
  // Its real path: LocalDisk refuses writes when the root is spelled differently from where it
  // really is (a Windows 8.3 short name such as C:\Users\ADMINI~1, which os.tmpdir() returns).
  return new LocalDisk({ root: realpathSync.native(root) });
}
