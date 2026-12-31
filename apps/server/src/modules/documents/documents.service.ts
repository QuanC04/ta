import { Injectable, NotFoundException } from '@nestjs/common';
import { MYSQL_MISSING_PARENT, mysqlErrorCode } from '../../database/errors.js';
import type { FolderDocument } from '../../database/schema.js';
import { type DocumentRow, DocumentsRepository } from './documents.repository.js';
import {
  type CreateDocument,
  type DocumentContent,
  documentContentSchema,
  type DocumentResponse,
  type DocumentSummary,
} from './documents.schemas.js';

function toSummary(row: DocumentRow): DocumentSummary {
  return {
    id: row.id,
    folderId: row.folderId,
    fileName: row.fileName,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toResponse(row: FolderDocument): DocumentResponse {
  // Stored content was validated on the way in; parse again so the response type is honest.
  return { ...toSummary(row), content: documentContentSchema.parse(JSON.parse(row.content)) };
}

@Injectable()
export class DocumentsService {
  constructor(private readonly documents: DocumentsRepository) {}

  async listForFolder(folderId: number): Promise<DocumentSummary[]> {
    return (await this.documents.findByFolder(folderId)).map(toSummary);
  }

  async get(id: number): Promise<DocumentResponse> {
    const row = await this.documents.findById(id);
    if (!row) throw new NotFoundException('Document not found');
    return toResponse(row);
  }

  async create(folderId: number, body: CreateDocument): Promise<DocumentResponse> {
    try {
      const row = await this.documents.create({
        folderId,
        fileName: body.fileName,
        content: JSON.stringify(body.content),
      });
      return toResponse(row);
    } catch (error) {
      if (mysqlErrorCode(error) === MYSQL_MISSING_PARENT) throw new NotFoundException('Folder not found');
      throw error;
    }
  }

  async updateContent(id: number, content: DocumentContent): Promise<DocumentResponse> {
    if (!(await this.documents.updateContent(id, JSON.stringify(content)))) {
      throw new NotFoundException('Document not found');
    }
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    if (!(await this.documents.delete(id))) throw new NotFoundException('Document not found');
  }
}
