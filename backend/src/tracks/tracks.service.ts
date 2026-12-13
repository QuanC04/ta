import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { access, unlink } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import type { Env } from '../config/env.js';
import type { Track } from '../db/schema.js';
import { sha256File } from './file-hash.js';
import { fileLooksLikeMp3, titleFromFileName } from './mp3.js';
import { type TrackResponse, toTrackResponse } from './track.response.js';
import { TracksRepository } from './tracks.repository.js';
import type { CreateTrack, UpdateProgress, UpdateTrack } from './tracks.schemas.js';
import { MYSQL_MISSING_PARENT, mysqlErrorCode } from '../db/errors.js';

/** A folderId that points nowhere fails the foreign key: answer 400, not 500. */
function mapFolderError(error: unknown): unknown {
  return mysqlErrorCode(error) === MYSQL_MISSING_PARENT ? new BadRequestException('Folder not found') : error;
}

/** The part of a Multer file the service needs. */
export interface StoredUpload {
  originalname: string;
  filename: string;
  path: string;
  size: number;
}

/** An upload that was already in the library: nothing new was stored. */
export interface DuplicateTrack extends TrackResponse {
  duplicate: true;
  /** It had no folder and was put in the folder the upload was for. */
  moved: boolean;
}

@Injectable()
export class TracksService {
  private readonly logger = new Logger(TracksService.name);
  readonly uploadDir: string;

  constructor(
    private readonly tracks: TracksRepository,
    config: ConfigService<Env, true>,
  ) {
    this.uploadDir = resolve(process.cwd(), config.get('UPLOAD_DIR', { infer: true }));
  }

  async findAll(): Promise<TrackResponse[]> {
    const rows = await this.tracks.findAll();
    return rows.map(toTrackResponse);
  }

  async findOne(id: number): Promise<TrackResponse> {
    const row = await this.tracks.findById(id);
    if (!row) throw new NotFoundException('Track not found');
    return toTrackResponse(row);
  }

  /**
   * Registers a file Multer already wrote to disk; removes it again if it is rejected. The same
   * MP3 uploaded again is not stored twice: the track that has it comes back instead, moved into
   * the upload's folder when it had none.
   */
  async create(file: StoredUpload | undefined, options: CreateTrack = {}): Promise<TrackResponse | DuplicateTrack> {
    if (!file) throw new BadRequestException('Send the MP3 in the "file" field');
    try {
      if (!(await fileLooksLikeMp3(file.path))) {
        throw new UnsupportedMediaTypeException('The file is not an MP3');
      }
      const existing = await this.findSameFile(file);
      if (existing) {
        await this.removeFile(file.path);
        const moved = options.folderId !== undefined && existing.folderId === null;
        if (moved) await this.tracks.update(existing.id, { folderId: options.folderId });
        this.logger.log(`"${file.originalname}" is already track ${existing.id}: not stored again`);
        return { ...toTrackResponse(moved ? { ...existing, folderId: options.folderId ?? null } : existing), duplicate: true, moved };
      }
      const row = await this.tracks.create({
        title: options.title?.trim() || titleFromFileName(file.originalname),
        originalName: file.originalname.slice(0, 255),
        fileName: file.filename,
        sizeBytes: file.size,
        folderId: options.folderId ?? null,
      });
      return toTrackResponse(row);
    } catch (error) {
      await this.removeFile(file.path);
      throw mapFolderError(error);
    }
  }

  /** Renames the track and/or moves it to another folder (folderId null: no folder). */
  async update(id: number, changes: UpdateTrack): Promise<TrackResponse> {
    let found: boolean;
    try {
      found = await this.tracks.update(id, changes);
    } catch (error) {
      throw mapFolderError(error);
    }
    if (!found) throw new NotFoundException('Track not found');
    return this.findOne(id);
  }

  async updateProgress(id: number, changes: UpdateProgress): Promise<TrackResponse> {
    const row = await this.tracks.findById(id);
    if (!row) throw new NotFoundException('Track not found');
    const duration = changes.durationSec ?? row.durationSec;
    const next = { ...changes };
    if (next.positionSec !== undefined && duration) {
      next.positionSec = Math.min(next.positionSec, duration);
    }
    if (!(await this.tracks.updateProgress(id, next))) throw new NotFoundException('Track not found');
    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    const row = await this.tracks.findById(id);
    if (!row) throw new NotFoundException('Track not found');
    if (!(await this.tracks.delete(id))) throw new NotFoundException('Track not found');
    await this.removeFile(this.pathOf(row.fileName));
  }

  /** Absolute path of a track's MP3, checked to exist. */
  async audioPath(id: number): Promise<string> {
    const row = await this.tracks.findById(id);
    if (!row) throw new NotFoundException('Track not found');
    const path = this.pathOf(row.fileName);
    try {
      await access(path);
    } catch {
      throw new NotFoundException('Audio file is missing on disk');
    }
    return path;
  }

  /** The track whose MP3 has exactly the uploaded bytes (same size, then same SHA-256), if any. */
  private async findSameFile(file: StoredUpload): Promise<Track | undefined> {
    const candidates = await this.tracks.findBySize(file.size);
    if (candidates.length === 0) return undefined;
    const hash = await sha256File(file.path);
    for (const row of candidates) {
      try {
        if ((await sha256File(this.pathOf(row.fileName))) === hash) return row;
      } catch {
        // Its file is gone from disk: not a copy of anything.
      }
    }
    return undefined;
  }

  /** basename() keeps a stored name from ever pointing outside the upload folder. */
  private pathOf(fileName: string): string {
    return join(this.uploadDir, basename(fileName));
  }

  private async removeFile(path: string): Promise<void> {
    try {
      await unlink(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.logger.warn(`Could not delete ${path}: ${(error as Error).message}`);
      }
    }
  }
}
