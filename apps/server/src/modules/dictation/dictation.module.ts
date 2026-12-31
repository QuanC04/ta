import { Module } from '@nestjs/common';
import { DictationController } from './dictation.controller.js';
import { DictationRepository } from './dictation.repository.js';
import { DictationService } from './dictation.service.js';

/** Results of dictation (nghe chép), line by line. */
@Module({
  controllers: [DictationController],
  providers: [DictationService, DictationRepository],
})
export class DictationModule {}
