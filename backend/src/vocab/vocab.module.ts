import { Module } from '@nestjs/common';
import { VocabController } from './vocab.controller.js';
import { VocabRepository } from './vocab.repository.js';
import { VocabService } from './vocab.service.js';

@Module({
  controllers: [VocabController],
  providers: [VocabService, VocabRepository],
})
export class VocabModule {}
