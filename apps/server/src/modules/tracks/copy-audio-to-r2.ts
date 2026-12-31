/**
 * Copies the MP3s that are still only on this machine (UPLOAD_DIR) to the R2 bucket, and fills in
 * the hashes of tracks stored before hashes were kept. Run from apps/server/ once R2_* is set in .env:
 *
 *   node dist-prod/modules/tracks/copy-audio-to-r2.js   (scripts/update.ps1 runs it before each restart)
 *
 * Safe to run again: files already in the bucket are skipped. The local files are kept.
 */
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { AppModule } from '../../app.module.js';
import type { Env } from '../../configs/env.js';
import { AudioStore } from '../../shared/storage/audio-store.js';
import { sha256File } from './file-hash.js';
import { TracksRepository } from './tracks.repository.js';

const logger = new Logger('CopyAudioToR2');

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  try {
    const audio = app.get(AudioStore);
    if (!audio.remote) {
      logger.log('R2 is not set up in apps/server/.env: the MP3s stay on this machine.');
      return;
    }
    const tracks = app.get(TracksRepository);
    const config = app.get<ConfigService<Env, true>>(ConfigService);
    const uploadDir = resolve(process.cwd(), config.get('UPLOAD_DIR', { infer: true }));

    let copied = 0;
    let already = 0;
    const lost: number[] = [];
    for (const track of await tracks.findAll()) {
      const local = join(uploadDir, basename(track.fileName));
      const onThisMachine = existsSync(local);
      if (!track.sha256 && onThisMachine) await tracks.setSha256(track.id, await sha256File(local));

      if (await audio.exists(track.fileName)) {
        already++;
      } else if (onThisMachine) {
        await audio.save(track.fileName, local, (await stat(local)).size);
        copied++;
        logger.log(`Copied track ${track.id} "${track.title}"`);
      } else {
        lost.push(track.id);
      }
    }

    logger.log(`${copied} copied, ${already} already in R2. The files in ${uploadDir} were kept.`);
    if (lost.length > 0) logger.warn(`No MP3 anywhere for track(s) ${lost.join(', ')}`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
  process.exitCode = 1;
});
