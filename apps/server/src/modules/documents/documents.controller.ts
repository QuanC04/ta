import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import {
  type CreateDocument,
  createDocumentSchema,
  idSchema,
  type UpdateDocument,
  updateDocumentSchema,
} from './documents.schemas.js';
import { DocumentsService } from './documents.service.js';

@Controller()
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get('folders/:folderId/documents')
  list(@Param('folderId', { schema: idSchema }) folderId: number) {
    return this.documents.listForFolder(folderId);
  }

  @Post('folders/:folderId/documents')
  create(
    @Param('folderId', { schema: idSchema }) folderId: number,
    @Body({ schema: createDocumentSchema }) body: CreateDocument,
  ) {
    return this.documents.create(folderId, body);
  }

  @Get('documents/:id')
  get(@Param('id', { schema: idSchema }) id: number) {
    return this.documents.get(id);
  }

  @Put('documents/:id')
  update(@Param('id', { schema: idSchema }) id: number, @Body({ schema: updateDocumentSchema }) body: UpdateDocument) {
    return this.documents.updateContent(id, body.content);
  }

  @Delete('documents/:id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: number): Promise<void> {
    await this.documents.remove(id);
  }
}
