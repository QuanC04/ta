import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { MYSQL_DUPLICATE, mysqlErrorCode } from '../../database/errors.js';
import type { Folder } from '../../database/schema.js';
import { FoldersRepository, type FolderWithCount } from './folders.repository.js';
import type { CreateFolder, UpdateFolder } from './folders.schemas.js';

export interface FolderResponse {
  id: number;
  name: string;
  level: string | null;
  trackCount: number;
  createdAt: string;
}

function toResponse(folder: Folder, trackCount = 0): FolderResponse {
  return {
    id: folder.id,
    name: folder.name,
    level: folder.level,
    trackCount,
    createdAt: folder.createdAt.toISOString(),
  };
}

@Injectable()
export class FoldersService {
  constructor(private readonly folders: FoldersRepository) {}

  async findAll(): Promise<FolderResponse[]> {
    const rows = await this.folders.findAll();
    return rows.map((r: FolderWithCount) => toResponse(r, r.trackCount));
  }

  async create(body: CreateFolder): Promise<FolderResponse> {
    try {
      return toResponse(await this.folders.create({ name: body.name, level: body.level ?? null }));
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async update(id: number, body: UpdateFolder): Promise<FolderResponse> {
    try {
      if (!(await this.folders.update(id, body))) throw new NotFoundException('Folder not found');
    } catch (error) {
      throw this.mapError(error);
    }
    const all = await this.findAll();
    const folder = all.find((f) => f.id === id);
    if (!folder) throw new NotFoundException('Folder not found');
    return folder;
  }

  async remove(id: number): Promise<void> {
    if (!(await this.folders.delete(id))) throw new NotFoundException('Folder not found');
  }

  private mapError(error: unknown): unknown {
    if (mysqlErrorCode(error) === MYSQL_DUPLICATE) {
      return new ConflictException('A folder with this name already exists');
    }
    return error;
  }
}
