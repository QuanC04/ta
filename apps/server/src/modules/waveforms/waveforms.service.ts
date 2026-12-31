import { Injectable, NotFoundException } from '@nestjs/common';
import { MYSQL_MISSING_PARENT, mysqlErrorCode } from '../../database/errors.js';
import { WaveformsRepository } from './waveforms.repository.js';
import type { SaveWaveform, WaveformResponse } from './waveforms.schemas.js';

@Injectable()
export class WaveformsService {
  constructor(private readonly waveforms: WaveformsRepository) {}

  async get(trackId: number): Promise<WaveformResponse> {
    const row = await this.waveforms.find(trackId);
    if (!row) throw new NotFoundException('No waveform yet');
    return row;
  }

  async save(trackId: number, data: SaveWaveform): Promise<WaveformResponse> {
    try {
      await this.waveforms.upsert(trackId, data);
    } catch (error) {
      if (mysqlErrorCode(error) === MYSQL_MISSING_PARENT) throw new NotFoundException('Track not found');
      throw error;
    }
    return data;
  }
}
