import { BadRequestException, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { diskStorage } from 'multer';
import type { Env } from '../../configs/env.js';
import { AudioLinksModule } from '../auth/audio-links.module.js';
import { AudioStoreModule } from '../../shared/storage/audio-store.module.js';
import { TracksController } from './tracks.controller.js';
import { TracksRepository } from './tracks.repository.js';
import { TracksService } from './tracks.service.js';

const MP3_MIME_TYPES = new Set(['audio/mpeg', 'audio/mp3', 'audio/mpeg3', 'audio/x-mpeg-3']);

/** Where an upload waits while it is checked, before it goes to the audio disk. */
export const INCOMING_DIR = '.incoming';

@Module({
  imports: [
    AudioStoreModule,
    AudioLinksModule,
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const destination = join(resolve(process.cwd(), config.get('UPLOAD_DIR', { infer: true })), INCOMING_DIR);
        mkdirSync(destination, { recursive: true });
        return {
          // Stream to disk so a large MP3 never sits in memory; we choose the name, never the client.
          storage: diskStorage({
            destination,
            filename: (_req, _file, cb) => cb(null, `${randomUUID()}.mp3`),
          }),
          limits: { fileSize: config.get('MAX_UPLOAD_MB', { infer: true }) * 1024 * 1024, files: 1 },
          defParamCharset: 'utf8', // keep Vietnamese file names readable
          fileFilter: (_req, file, cb) => {
            const isMp3 = MP3_MIME_TYPES.has(file.mimetype) || /\.mp3$/i.test(file.originalname);
            if (isMp3) cb(null, true);
            else (cb as (error: Error) => void)(new BadRequestException('Only MP3 files are accepted'));
          },
        };
      },
    }),
  ],
  controllers: [TracksController],
  providers: [TracksService, TracksRepository],
  // AlignmentModule runs Whisper on a track's MP3.
  exports: [TracksService],
})
export class TracksModule {}
