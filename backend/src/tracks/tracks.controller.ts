import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { TracksService } from './tracks.service.js';
import {
  type CreateTrack,
  createTrackSchema,
  trackIdSchema,
  type UpdateProgress,
  type UpdateTrack,
  updateProgressSchema,
  updateTrackSchema,
} from './tracks.schemas.js';

@Controller('tracks')
export class TracksController {
  constructor(private readonly tracks: TracksService) {}

  @Get()
  findAll() {
    return this.tracks.findAll();
  }

  /** multipart/form-data: `file` (the MP3), optional `title` and `folderId`. Storage and size limit come from TracksModule. */
  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async create(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body({ schema: createTrackSchema }) body: CreateTrack,
    @Res({ passthrough: true }) res: Response,
  ) {
    const track = await this.tracks.create(file, body);
    // The same MP3 was already in the library: 200 with that track, nothing created.
    if ('duplicate' in track) res.status(200);
    return track;
  }

  @Get(':id')
  findOne(@Param('id', { schema: trackIdSchema }) id: number) {
    return this.tracks.findOne(id);
  }

  /** `{ title?, folderId? }`: rename and/or move to a folder (`folderId: null` removes it from its folder). */
  @Patch(':id')
  update(
    @Param('id', { schema: trackIdSchema }) id: number,
    @Body({ schema: updateTrackSchema }) body: UpdateTrack,
  ) {
    return this.tracks.update(id, body);
  }

  @Patch(':id/progress')
  updateProgress(
    @Param('id', { schema: trackIdSchema }) id: number,
    @Body({ schema: updateProgressSchema }) body: UpdateProgress,
  ) {
    return this.tracks.updateProgress(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: trackIdSchema }) id: number): Promise<void> {
    await this.tracks.remove(id);
  }

  /**
   * Streams the MP3. Express's sendFile answers Range requests with 206 Partial
   * Content, which the browser's <audio> element needs to seek.
   */
  @Get(':id/audio')
  async audio(@Param('id', { schema: trackIdSchema }) id: number, @Res() res: Response): Promise<void> {
    const path = await this.tracks.audioPath(id);
    await new Promise<void>((resolve, reject) => {
      res.sendFile(
        path,
        {
          acceptRanges: true,
          headers: {
            'Content-Type': 'audio/mpeg',
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'private, max-age=3600',
          },
        },
        (error) => {
          if (!error) return resolve();
          if (res.headersSent) return resolve(); // client went away mid-stream
          reject(new NotFoundException('Audio file is missing on disk'));
        },
      );
    });
  }
}
