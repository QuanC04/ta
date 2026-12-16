import { Module } from '@nestjs/common';
import { AudioLinksModule } from '../auth/audio-links.module.js';
import { VocabController } from './vocab.controller.js';
import { VocabRepository } from './vocab.repository.js';
import { VocabService } from './vocab.service.js';

@Module({
  imports: [AudioLinksModule],
  controllers: [VocabController],
  providers: [VocabService, VocabRepository],
})
export class VocabModule {}
