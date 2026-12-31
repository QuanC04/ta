import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule, ObserveInstrument } from './app.module.js';
import { configureApplication } from './configure-application.js';
import type { Env } from './configs/env.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
  });
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  configureApplication(app);
  app.enableCors({
    origin: config.get('CORS_ORIGIN', { infer: true }).split(',').map((origin) => origin.trim()),
    // Content-Disposition: the CSV export's file name, read by fetch() on another origin.
    exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length', 'Content-Disposition'],
  });
  app.enableShutdownHooks();

  if (!config.get('APP_PASSWORD', { infer: true })) {
    new Logger('Auth').warn('APP_PASSWORD is not set: every route is open to anyone who can reach this server');
  }

  await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
