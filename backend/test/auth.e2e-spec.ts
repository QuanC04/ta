import { ConfigModule } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { InMemoryDisk, STORAGE_MODULE_OPTIONS } from '@nestjs/storage';
import { Test } from '@nestjs/testing';
import { tmpdir } from 'node:os';
import request from 'supertest';
import { AppController } from '../src/app.controller.js';
import { configureApp } from '../src/app.setup.js';
import { AppService } from '../src/app.service.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { LOGIN_ATTEMPTS } from '../src/auth/auth.constants.js';
import type { Track } from '../src/db/schema.js';
import { TracksModule } from '../src/tracks/tracks.module.js';
import { TracksRepository } from '../src/tracks/tracks.repository.js';

const PASSWORD = 'correct horse battery';
const MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(997, 1)]);

/** Track 1, whose MP3 is on the (in-memory) audio disk; no MySQL. */
const track: Track = {
  id: 1,
  title: 'Lesson 1',
  originalName: 'lesson-1.mp3',
  fileName: 'abc.mp3',
  sizeBytes: MP3.length,
  durationSec: null,
  positionSec: 0,
  playbackRate: 1,
  folderId: null,
  sha256: null,
  createdAt: new Date('2026-12-16T00:00:00Z'),
  lastPlayedAt: null,
} as Track;
const tracks = {
  findAll: async () => [track],
  findById: async (id: number) => (id === 1 ? track : undefined),
};

/** The lock, the tracks API and GET /, with APP_PASSWORD set or not. */
async function createApp(settings: Record<string, string>): Promise<NestExpressApplication> {
  const disk = new InMemoryDisk();
  await disk.put('abc.mp3', MP3);
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ UPLOAD_DIR: tmpdir(), MAX_UPLOAD_MB: 1, ...settings })],
      }),
      AuthModule,
      TracksModule,
    ],
    controllers: [AppController],
    providers: [AppService],
  })
    .overrideProvider(TracksRepository)
    .useValue(tracks)
    .overrideProvider(STORAGE_MODULE_OPTIONS)
    .useValue({ disks: { audio: disk } })
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

const locked = { APP_PASSWORD: PASSWORD, AUTH_SECRET: 's'.repeat(32) };

describe('The lock (e2e, no MySQL)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createApp(locked);
  });
  afterAll(() => app.close());

  it('keeps every route closed without a token, except GET /', async () => {
    await request(app.getHttpServer()).get('/').expect(200);
    const res = await request(app.getHttpServer()).get('/tracks').expect(401);
    expect(res.headers['www-authenticate']).toContain('Bearer');
    await request(app.getHttpServer()).get('/tracks').set('Authorization', 'Bearer not-a-token').expect(401);
  });

  it('signs in with the password, then lets the token through', async () => {
    await request(app.getHttpServer()).post('/auth/login').send({ password: 'wrong password!' }).expect(401);
    await request(app.getHttpServer()).post('/auth/login').send({}).expect(400);

    const login = await request(app.getHttpServer()).post('/auth/login').send({ password: PASSWORD }).expect(200);
    expect(login.body.expiresIn).toBeGreaterThan(170 * 24 * 3600);

    const list = await request(app.getHttpServer())
      .get('/tracks')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(list.body[0].audioUrl).toMatch(/^\/tracks\/1\/audio\?exp=\d+&sig=/);
  });

  it('plays the MP3 from its signed link only (an <audio> element sends no token)', async () => {
    const { body } = await request(app.getHttpServer()).post('/auth/login').send({ password: PASSWORD }).expect(200);
    const list = await request(app.getHttpServer()).get('/tracks').set('Authorization', `Bearer ${body.accessToken}`);
    const audioUrl: string = list.body[0].audioUrl;

    const audio = await request(app.getHttpServer()).get(audioUrl).expect(200);
    expect(Buffer.from(audio.body as Buffer).equals(MP3)).toBe(true);

    await request(app.getHttpServer()).get('/tracks/1/audio').expect(401);
    await request(app.getHttpServer()).get(audioUrl.replace(/sig=[^&]+/, 'sig=forged')).expect(401);
    await request(app.getHttpServer()).get(audioUrl.replace('/tracks/1/', '/tracks/2/')).expect(401);
  });
});

describe('The lock against guessing (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createApp(locked);
  });
  afterAll(() => app.close());

  it(`answers 429 after ${LOGIN_ATTEMPTS} tries, even with the right password`, async () => {
    for (let i = 0; i < LOGIN_ATTEMPTS; i++) {
      await request(app.getHttpServer()).post('/auth/login').send({ password: `guess ${i} wrong` }).expect(401);
    }
    await request(app.getHttpServer()).post('/auth/login').send({ password: PASSWORD }).expect(429);
  });
});

describe('Without APP_PASSWORD (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createApp({});
  });
  afterAll(() => app.close());

  it('stays open, with bare audio links, and has nothing to sign in to', async () => {
    const list = await request(app.getHttpServer()).get('/tracks').expect(200);
    expect(list.body[0].audioUrl).toBe('/tracks/1/audio');
    await request(app.getHttpServer()).get('/tracks/1/audio').expect(200);
    await request(app.getHttpServer()).post('/auth/login').send({ password: PASSWORD }).expect(400);
  });
});
