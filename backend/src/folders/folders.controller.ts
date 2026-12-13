import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { FoldersService } from './folders.service.js';
import {
  type CreateFolder,
  createFolderSchema,
  folderIdSchema,
  type UpdateFolder,
  updateFolderSchema,
} from './folders.schemas.js';

@Controller('folders')
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  @Get()
  findAll() {
    return this.folders.findAll();
  }

  @Post()
  create(@Body({ schema: createFolderSchema }) body: CreateFolder) {
    return this.folders.create(body);
  }

  @Patch(':id')
  update(
    @Param('id', { schema: folderIdSchema }) id: number,
    @Body({ schema: updateFolderSchema }) body: UpdateFolder,
  ) {
    return this.folders.update(id, body);
  }

  /** Deletes the folder only; its tracks stay, without a folder. */
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: folderIdSchema }) id: number): Promise<void> {
    await this.folders.remove(id);
  }
}
