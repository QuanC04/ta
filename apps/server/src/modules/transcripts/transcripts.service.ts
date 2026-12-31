import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { MYSQL_MISSING_PARENT, mysqlErrorCode } from '../../database/errors.js';
import { TranscriptsRepository } from './transcripts.repository.js';
import {
  type SaveTranscript,
  SEARCH_LIMIT,
  type TranscriptMatch,
  type TranscriptResponse,
  type TranscriptSummary,
} from './transcripts.schemas.js';

@Injectable()
export class TranscriptsService {
  constructor(private readonly transcripts: TranscriptsRepository) {}

  /** Lines of every transcript that contain `text`, at most SEARCH_LIMIT. */
  search(text: string): Promise<TranscriptMatch[]> {
    return this.transcripts.search(text, SEARCH_LIMIT);
  }

  summaries(): Promise<TranscriptSummary[]> {
    return this.transcripts.summaries();
  }

  async get(trackId: number): Promise<TranscriptResponse> {
    const found = await this.transcripts.find(trackId);
    if (!found) throw new NotFoundException('No transcript yet');
    return {
      trackId,
      label: found.transcript.label,
      updatedAt: found.transcript.updatedAt.toISOString(),
      lines: found.lines.map((l) => ({
        position: l.position,
        speaker: l.speaker,
        text: l.text,
        startSec: l.startSec,
        endSec: l.endSec,
      })),
    };
  }

  async save(trackId: number, data: SaveTranscript): Promise<TranscriptResponse> {
    for (const [i, line] of data.lines.entries()) {
      if (line.startSec !== null && line.endSec !== null && line.endSec < line.startSec) {
        throw new BadRequestException(`Line ${i + 1} ends before it starts`);
      }
    }
    try {
      await this.transcripts.replace(trackId, data);
    } catch (error) {
      if (mysqlErrorCode(error) === MYSQL_MISSING_PARENT) throw new NotFoundException('Track not found');
      throw error;
    }
    return this.get(trackId);
  }

  async remove(trackId: number): Promise<void> {
    if (!(await this.transcripts.delete(trackId))) throw new NotFoundException('No transcript yet');
  }
}
