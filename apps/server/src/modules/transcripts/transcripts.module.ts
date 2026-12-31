import { Module } from '@nestjs/common';
import { TranscriptsController } from './transcripts.controller.js';
import { TranscriptsRepository } from './transcripts.repository.js';
import { TranscriptsService } from './transcripts.service.js';

@Module({
  controllers: [TranscriptsController],
  providers: [TranscriptsService, TranscriptsRepository],
  // The alignment module reads the saved lines to time their words.
  exports: [TranscriptsService],
})
export class TranscriptsModule {}
