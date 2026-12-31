import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq } from 'drizzle-orm';
import type { Database } from '../../types/database.js';
import { type FolderDocument, folderDocuments } from '../../database/schema.js';

export type DocumentRow = Omit<FolderDocument, 'content'>;

@Injectable()
export class DocumentsRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Newest first, without the (large) content. */
  findByFolder(folderId: number): Promise<DocumentRow[]> {
    return this.db
      .select({
        id: folderDocuments.id,
        folderId: folderDocuments.folderId,
        fileName: folderDocuments.fileName,
        createdAt: folderDocuments.createdAt,
        updatedAt: folderDocuments.updatedAt,
      })
      .from(folderDocuments)
      .where(eq(folderDocuments.folderId, folderId))
      .orderBy(desc(folderDocuments.id));
  }

  async findById(id: number): Promise<FolderDocument | undefined> {
    const [row] = await this.db.select().from(folderDocuments).where(eq(folderDocuments.id, id)).limit(1);
    return row;
  }

  async create(values: { folderId: number; fileName: string; content: string }): Promise<FolderDocument> {
    const [{ id }] = await this.db.insert(folderDocuments).values(values).$returningId();
    const row = await this.findById(id);
    if (!row) throw new Error(`Document ${id} vanished right after insert`);
    return row;
  }

  async updateContent(id: number, content: string): Promise<boolean> {
    const [result] = await this.db
      .update(folderDocuments)
      .set({ content, updatedAt: new Date() })
      .where(eq(folderDocuments.id, id));
    return result.affectedRows > 0;
  }

  async delete(id: number): Promise<boolean> {
    const [result] = await this.db.delete(folderDocuments).where(eq(folderDocuments.id, id));
    return result.affectedRows > 0;
  }
}
