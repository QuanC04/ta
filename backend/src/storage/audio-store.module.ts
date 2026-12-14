import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StorageModule } from '@nestjs/storage';
import type { Env } from '../config/env.js';
import { createAudioDisk } from './audio-disk.js';
import { AudioStore } from './audio-store.js';

/**
 * The one disk of the app, for the tracks' MP3s: R2 or UPLOAD_DIR (see createAudioDisk).
 * Tests swap it by overriding STORAGE_MODULE_OPTIONS.
 */
@Module({
  imports: [
    StorageModule.forRootAsync({
      inject: [ConfigService],
      // Read loosely: tests load only the settings they need.
      useFactory: (config: ConfigService<Partial<Env>>) => ({
        disks: {
          audio: createAudioDisk({
            UPLOAD_DIR: config.get('UPLOAD_DIR', { infer: true }) ?? 'uploads',
            R2_ACCOUNT_ID: config.get('R2_ACCOUNT_ID', { infer: true }) ?? '',
            R2_ACCESS_KEY_ID: config.get('R2_ACCESS_KEY_ID', { infer: true }) ?? '',
            R2_SECRET_ACCESS_KEY: config.get('R2_SECRET_ACCESS_KEY', { infer: true }) ?? '',
            R2_BUCKET: config.get('R2_BUCKET', { infer: true }) ?? '',
          }),
        },
      }),
    }),
  ],
  providers: [AudioStore],
  exports: [AudioStore],
})
export class AudioStoreModule {}
