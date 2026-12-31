import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';

// Boots the whole app, so it needs a real MySQL database: set DATABASE_URL to run it.
describe.skipIf(!process.env.DATABASE_URL)('HealthController (e2e, needs MySQL)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const { AppModule } = await import('../src/app.module.js');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer()).get('/').expect(200).expect('Hello World!');
  });

  it('/tracks (GET)', () => {
    return request(app.getHttpServer()).get('/tracks').expect(200);
  });

  afterEach(async () => {
    await app.close();
  });
});
