import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UnauthorizedException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-express';
import { serveFile } from '@nestjs/storage';
import type { Request, Response } from 'express';
import { AUDIO_CACHE_CONTROL, AUDIO_LINK_CACHE_CONTROL } from '../../shared/storage/audio-store.js';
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
   * Plays the MP3. From R2: a redirect to a signed link, so the browser downloads from the bucket
   * itself. From a local disk: the bytes, with Range requests (206) for the <audio> element to seek.
   */
  // An <audio> element sends no token: the link carries a signature instead (AudioLinks).
  @Public()
  @Get(':id/audio')
  async audio(
    @Param('id', { schema: trackIdSchema }) id: number,
    @Query('exp') exp: string | undefined,
    @Query('sig') sig: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    if (!this.tracks.audioLinkValid(id, exp, sig)) throw new UnauthorizedException('This audio link has expired or is not valid');
    const source = await this.tracks.audioSource(id);
    if ('url' in source) {
      res.status(302);
      res.setHeader('Location', source.url);
      res.setHeader('Cache-Control', AUDIO_LINK_CACHE_CONTROL);
      return undefined;
    }
    return serveFile(source.disk, source.key, { req, res, disposition: 'inline', cacheControl: AUDIO_CACHE_CONTROL });
  }

  /**
   * `{ url }` to fetch() the MP3 from (the waveform needs its bytes): fetching /audio would follow
   * the redirect to R2 with `Origin: null`, which the bucket's CORS rules don't allow.
   */
  @Get(':id/audio/link')
  audioLink(@Param('id', { schema: trackIdSchema }) id: number) {
    return this.tracks.audioLink(id);
  }
}
