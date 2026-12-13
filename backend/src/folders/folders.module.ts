import { Module } from '@nestjs/common';
import { FoldersController } from './folders.controller.js';
import { FoldersRepository } from './folders.repository.js';
import { FoldersService } from './folders.service.js';

@Module({
  controllers: [FoldersController],
  providers: [FoldersService, FoldersRepository],
})
export class FoldersModule {}
