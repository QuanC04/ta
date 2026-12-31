import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StorageModule } from '@nestjs/storage';
import type { Env } from '../../configs/env.js';
import { type AudioDiskSettings, createAudioDisk, createLocalCopyDisk } from './audio-disk.js';
import { AudioStore, LOCAL_AUDIO_COPY } from './audio-store.js';

/** Read loosely: tests load only the settings they need. */
function diskSettings(config: ConfigService<Partial<Env>>): AudioDiskSettings {
  return {
    UPLOAD_DIR: config.get('UPLOAD_DIR', { infer: true }) ?? 'uploads',
    R2_ACCOUNT_ID: config.get('R2_ACCOUNT_ID', { infer: true }) ?? '',
    R2_ACCESS_KEY_ID: config.get('R2_ACCESS_KEY_ID', { infer: true }) ?? '',
    R2_SECRET_ACCESS_KEY: config.get('R2_SECRET_ACCESS_KEY', { infer: true }) ?? '',
    R2_BUCKET: config.get('R2_BUCKET', { infer: true }) ?? '',
  };
}

/**
 * The one disk of the app, for the tracks' MP3s: R2 or UPLOAD_DIR (see createAudioDisk).
 * Tests swap it by overriding STORAGE_MODULE_OPTIONS.
 */
@Module({
  imports: [
    StorageModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Partial<Env>>) => ({ disks: { audio: createAudioDisk(diskSettings(config)) } }),
    }),
  ],
  providers: [
    AudioStore,
    {
      provide: LOCAL_AUDIO_COPY,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Partial<Env>>) => createLocalCopyDisk(diskSettings(config)),
    },
  ],
  exports: [AudioStore],
})
export class AudioStoreModule {}
