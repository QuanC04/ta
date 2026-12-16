import { Module } from '@nestjs/common';
import { AudioLinks } from './audio-links.js';
import { AuthSettings } from './auth-settings.js';

/** The lock's settings and the signed audio links, for the modules that hand out or check them. */
@Module({
  providers: [AuthSettings, AudioLinks],
  exports: [AuthSettings, AudioLinks],
})
export class AudioLinksModule {}
