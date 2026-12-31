import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { StorageDisk } from '@nestjs/storage';
import { unlink } from 'node:fs/promises';
import type { Track } from '../../database/schema.js';
import { MYSQL_MISSING_PARENT, mysqlErrorCode } from '../../database/errors.js';
import { AudioLinks } from '../auth/audio-links.js';
import { AudioStore } from '../../shared/storage/audio-store.js';
import { sha256File } from './file-hash.js';
import { fileLooksLikeMp3, titleFromFileName } from './mp3.js';
import { type TrackResponse, toTrackResponse } from './track.response.js';
import { TracksRepository } from './tracks.repository.js';
import type { CreateTrack, UpdateProgress, UpdateTrack } from './tracks.schemas.js';

/** A folderId that points nowhere fails the foreign key: answer 400, not 500. */
function mapFolderError(error: unknown): unknown {
  return mysqlErrorCode(error) === MYSQL_MISSING_PARENT ? new BadRequestException('Folder not found') : error;
}

/** The part of a Multer file the service needs: the upload, waiting on this machine. */
export interface StoredUpload {
  originalname: string;
  /** Becomes the key of the MP3 on the audio disk. */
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

/** Where the browser gets a track's MP3: a signed bucket link, or the API's own audio route (from `disk`). */
export type AudioSource = { url: string } | { key: string; disk: StorageDisk };

@Injectable()
export class TracksService {
  private readonly logger = new Logger(TracksService.name);

  constructor(
    private readonly tracks: TracksRepository,
    private readonly audio: AudioStore,
    private readonly links: AudioLinks,
  ) {}

  private readonly response = (track: Track): TrackResponse => toTrackResponse(track, this.links.path(track.id));

  /** False for a link to the audio route that is not one AudioLinks signed for this track (when locked). */
  audioLinkValid(id: number, exp: string | undefined, sig: string | undefined): boolean {
    return this.links.verify(id, exp, sig);
  }

  async findAll(): Promise<TrackResponse[]> {
    const rows = await this.tracks.findAll();
    return rows.map(this.response);
  }

  async findOne(id: number): Promise<TrackResponse> {
    return this.response(await this.require(id));
  }

  /**
   * Checks an upload Multer left on this machine and moves it to the audio disk; the local
   * copy is always removed. The same MP3 uploaded again is not stored twice: the track that
   * has it comes back instead, moved into the upload's folder when it had none.
   */
  async create(file: StoredUpload | undefined, options: CreateTrack = {}): Promise<TrackResponse | DuplicateTrack> {
    if (!file) throw new BadRequestException('Send the MP3 in the "file" field');
    try {
      if (!(await fileLooksLikeMp3(file.path))) {
        throw new UnsupportedMediaTypeException('The file is not an MP3');
      }
      const sha256 = await sha256File(file.path);
      const existing = await this.findSameFile(file.size, sha256);
      if (existing) {
        const moved = options.folderId !== undefined && existing.folderId === null;
        if (moved) await this.tracks.update(existing.id, { folderId: options.folderId });
        this.logger.log(`"${file.originalname}" is already track ${existing.id}: not stored again`);
        return { ...this.response(moved ? { ...existing, folderId: options.folderId ?? null } : existing), duplicate: true, moved };
      }

      await this.audio.save(file.filename, file.path, file.size);
      try {
        const row = await this.tracks.create({
          title: options.title?.trim() || titleFromFileName(file.originalname),
          originalName: file.originalname.slice(0, 255),
          fileName: file.filename,
          sizeBytes: file.size,
          sha256,
          folderId: options.folderId ?? null,
        });
        return this.response(row);
      } catch (error) {
        await this.removeAudio(file.filename);
        throw error;
      }
    } catch (error) {
      throw mapFolderError(error);
    } finally {
      await this.removeUpload(file.path);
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
    const row = await this.require(id);
    const duration = changes.durationSec ?? row.durationSec;
    const next = { ...changes };
    if (next.positionSec !== undefined && duration) {
      next.positionSec = Math.min(next.positionSec, duration);
    }
    if (!(await this.tracks.updateProgress(id, next))) throw new NotFoundException('Track not found');
    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    const row = await this.require(id);
    if (!(await this.tracks.delete(id))) throw new NotFoundException('Track not found');
    await this.removeAudio(row.fileName);
  }

  /** Where to send the browser for a track's MP3. */
  async audioSource(id: number): Promise<AudioSource> {
    const row = await this.require(id);
    const url = await this.audio.link(row.fileName);
    return url ? { url } : { key: row.fileName, disk: await this.audio.diskFor(row.fileName) };
  }

  /** A URL the frontend can fetch() the MP3 from: the signed bucket link, or the API's audio route. */
  async audioLink(id: number): Promise<{ url: string }> {
    const source = await this.audioSource(id);
    return { url: 'url' in source ? source.url : this.links.path(id) };
  }

  /** Runs `use` with the track's MP3 as a file on this machine (a temporary copy when it is in R2). */
  async withAudioFile<T>(id: number, use: (path: string) => Promise<T>, signal?: AbortSignal): Promise<T> {
    const row = await this.require(id);
    return this.audio.withLocalFile(row.fileName, use, signal);
  }

  private async require(id: number): Promise<Track> {
    const row = await this.tracks.findById(id);
    if (!row) throw new NotFoundException('Track not found');
    return row;
  }

  /** The track whose MP3 has exactly these bytes (same size, then same SHA-256), if any. */
  private async findSameFile(size: number, sha256: string): Promise<Track | undefined> {
    for (const row of await this.tracks.findBySize(size)) {
      if ((row.sha256 ?? (await this.hashStoredFile(row))) === sha256) return row;
    }
    return undefined;
  }

  /** Hashes the MP3 of a track stored before hashes were kept, and keeps the hash. */
  private async hashStoredFile(row: Track): Promise<string | undefined> {
    let sha256: string;
    try {
      sha256 = await this.audio.sha256(row.fileName);
    } catch (error) {
      if (error instanceof NotFoundException) return undefined; // its file is gone: not a copy of anything
      throw error;
    }
    await this.tracks.setSha256(row.id, sha256);
    return sha256;
  }

  /** Best effort: a file left behind only takes space. */
  private async removeAudio(key: string): Promise<void> {
    try {
      await this.audio.remove(key);
    } catch (error) {
      this.logger.warn(`Could not delete the MP3 ${key}: ${(error as Error).message}`);
    }
  }

  private async removeUpload(path: string): Promise<void> {
    try {
      await unlink(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.logger.warn(`Could not delete ${path}: ${(error as Error).message}`);
      }
    }
  }
}
