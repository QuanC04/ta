import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigModule } from '@nestjs/config';
import { InMemoryDisk, S3Disk, STORAGE_MODULE_OPTIONS } from '@nestjs/storage';
import { Test } from '@nestjs/testing';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { configureApplication } from '../src/configure-application.js';
import type { NewTrack, Track } from '../src/database/schema.js';
import { INCOMING_DIR, TracksModule } from '../src/modules/tracks/tracks.module.js';
import { TracksRepository } from '../src/modules/tracks/tracks.repository.js';

/** In-memory stand-in for the MySQL repository, so this runs without a database. */
class FakeTracksRepository {
  private rows = new Map<number, Track>();
  private nextId = 1;

  async findAll() {
    return [...this.rows.values()];
  }
  async findBySize(sizeBytes: number) {
    return [...this.rows.values()].filter((row) => row.sizeBytes === sizeBytes);
  }
  async findById(id: number) {
    return this.rows.get(id);
  }
  async create(values: NewTrack) {
    const row: Track = {
      id: this.nextId++,
      durationSec: null,
      positionSec: 0,
      playbackRate: 1,
      folderId: null,
      sha256: null,
      createdAt: new Date(),
      lastPlayedAt: null,
      ...values,
    } as Track;
    this.rows.set(row.id, row);
    return row;
  }
  async updateProgress(id: number, changes: Partial<Track>) {
    const row = this.rows.get(id);
    if (!row) return false;
    this.rows.set(id, { ...row, ...changes, lastPlayedAt: new Date() });
    return true;
  }
  async update(id: number, changes: Partial<Track>) {
    return this.updateProgress(id, changes);
  }
  async setSha256(id: number, sha256: string) {
    await this.update(id, { sha256 });
  }
  async delete(id: number) {
    return this.rows.delete(id);
  }
}

// An ID3 header followed by filler: enough to pass the MP3 signature check.
const MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(4997, 1)]);

/** The app with TracksModule, a fake MySQL and the given audio disk. */
async function createApp(uploadDir: string, disk: InMemoryDisk | S3Disk): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ UPLOAD_DIR: uploadDir, MAX_UPLOAD_MB: 1 })],
      }),
      TracksModule,
    ],
  })
    .overrideProvider(TracksRepository)
    .useClass(FakeTracksRepository)
    .overrideProvider(STORAGE_MODULE_OPTIONS)
    .useValue({ disks: { audio: disk } })
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApplication(app);
  await app.init();
  return app;
}

describe('Tracks (e2e)', () => {
  let app: NestExpressApplication;
  let uploadDir: string;
  let disk: InMemoryDisk;
  /** Uploads waiting to be checked: always emptied. */
  const incoming = () => readdir(join(uploadDir, INCOMING_DIR));

  beforeEach(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'tracks-e2e-'));
    disk = new InMemoryDisk();
    app = await createApp(uploadDir, disk);
  });

  afterEach(async () => {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  });

  async function uploadLesson() {
    const res = await request(app.getHttpServer())
      .post('/tracks')
      .attach('file', MP3, { filename: 'Bài_1.mp3', contentType: 'audio/mpeg' })
      .expect(201);
    return res.body as { id: number; title: string; audioUrl: string };
  }

  it('uploads an MP3 and lists it', async () => {
    const track = await uploadLesson();
    expect(track.title).toBe('Bài 1');

    const list = await request(app.getHttpServer()).get('/tracks').expect(200);
    expect(list.body).toHaveLength(1);
    expect(disk.keys()).toHaveLength(1);
    expect(await incoming()).toHaveLength(0);
  });

  it('does not store the same MP3 twice', async () => {
    const first = await uploadLesson();

    const again = await request(app.getHttpServer())
      .post('/tracks')
      .attach('file', MP3, { filename: 'Copy of lesson.mp3', contentType: 'audio/mpeg' })
      .expect(200);
    expect(again.body).toMatchObject({ id: first.id, title: 'Bài 1', duplicate: true, moved: false });
    expect((await request(app.getHttpServer()).get('/tracks').expect(200)).body).toHaveLength(1);
    expect(disk.keys()).toHaveLength(1);
    expect(await incoming()).toHaveLength(0);

    // Once deleted, it can be uploaded again.
    await request(app.getHttpServer()).delete(`/tracks/${first.id}`).expect(204);
    await uploadLesson();
  });

  it('serves byte ranges so the player can seek', async () => {
    const track = await uploadLesson();

    const res = await request(app.getHttpServer())
      .get(track.audioUrl)
      .set('Range', 'bytes=0-99')
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(206);

    expect(res.headers['content-range']).toBe(`bytes 0-99/${MP3.length}`);
    expect(res.headers['content-type']).toContain('audio/mpeg');
    expect((res.body as Buffer).length).toBe(100);
  });

  it('rejects a file that is not an MP3', async () => {
    await request(app.getHttpServer())
      .post('/tracks')
      .attach('file', Buffer.from('<html></html>'), { filename: 'fake.mp3', contentType: 'audio/mpeg' })
      .expect(415);
    expect(disk.keys()).toHaveLength(0);
    expect(await incoming()).toHaveLength(0);
  });

  it('rejects a non-MP3 file name and type', async () => {
    await request(app.getHttpServer())
      .post('/tracks')
      .attach('file', Buffer.from('hello'), { filename: 'notes.txt', contentType: 'text/plain' })
      .expect(400);
  });

  it('saves progress and validates the body', async () => {
    const track = await uploadLesson();

    const res = await request(app.getHttpServer())
      .patch(`/tracks/${track.id}/progress`)
      .send({ positionSec: 12.5, playbackRate: 0.9 })
      .expect(200);
    expect(res.body).toMatchObject({ positionSec: 12.5, playbackRate: 0.9 });

    await request(app.getHttpServer())
      .patch(`/tracks/${track.id}/progress`)
      .send({ positionSec: -1 })
      .expect(400);
  });

  it('deletes the track and its file', async () => {
    const track = await uploadLesson();

    await request(app.getHttpServer()).delete(`/tracks/${track.id}`).expect(204);
    await request(app.getHttpServer()).get(`/tracks/${track.id}`).expect(404);
    expect(disk.keys()).toHaveLength(0);
  });

  it('gives the API route as the link to fetch the MP3 from', async () => {
    const track = await uploadLesson();
    const res = await request(app.getHttpServer()).get(`/tracks/${track.id}/audio/link`).expect(200);
    expect(res.body).toEqual({ url: track.audioUrl });
    await request(app.getHttpServer()).get('/tracks/99/audio/link').expect(404);
  });
});

describe('Tracks in R2 (e2e)', () => {
  let app: NestExpressApplication;
  let uploadDir: string;
  /** Stands in for R2: accepts every request. */
  const r2 = vi.fn(async () => new Response(null, { status: 200, headers: { ETag: '"etag"' } }));

  beforeAll(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'tracks-r2-e2e-'));
    const disk = new S3Disk({
      endpoint: 'https://acc123.r2.cloudflarestorage.com',
      region: 'auto',
      bucket: 'ta-audio',
      credentials: { accessKeyId: 'id', secretAccessKey: 'secret' },
      fetch: r2 as unknown as typeof fetch,
    });
    app = await createApp(uploadDir, disk);
  });

  afterAll(async () => {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  });

  it('uploads to the bucket and sends the player there with a signed link', async () => {
    const upload = await request(app.getHttpServer())
      .post('/tracks')
      .attach('file', MP3, { filename: 'Bài_1.mp3', contentType: 'audio/mpeg' })
      .expect(201);
    const [url, init] = r2.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('PUT');
    expect(String(url)).toContain('acc123.r2.cloudflarestorage.com');
    expect(await readdir(join(uploadDir, INCOMING_DIR))).toHaveLength(0);

    const audio = await request(app.getHttpServer()).get(upload.body.audioUrl).expect(302);
    expect(audio.headers.location).toContain('X-Amz-Signature=');
    expect(audio.headers['cache-control']).toBe('private, max-age=3600');

    const link = await request(app.getHttpServer()).get(`${upload.body.audioUrl}/link`).expect(200);
    expect(link.body.url).toContain('X-Amz-Signature=');
  });
});
