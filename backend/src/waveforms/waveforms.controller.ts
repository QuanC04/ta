import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { WaveformsService } from './waveforms.service.js';
import { type SaveWaveform, saveWaveformSchema, trackIdSchema } from './waveforms.schemas.js';

/** The browser computes the peaks once (Web Audio API) and stores them here. */
@Controller('tracks/:trackId/waveform')
export class WaveformsController {
  constructor(private readonly waveforms: WaveformsService) {}

  @Get()
  get(@Param('trackId', { schema: trackIdSchema }) trackId: number) {
    return this.waveforms.get(trackId);
  }

  @Put()
  save(
    @Param('trackId', { schema: trackIdSchema }) trackId: number,
    @Body({ schema: saveWaveformSchema }) body: SaveWaveform,
  ) {
    return this.waveforms.save(trackId, body);
  }
}
