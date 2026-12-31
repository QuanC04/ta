import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';

/**
 * App-wide settings shared by main.ts and the e2e tests, so tests run the
 * same pipes and body limits as the real app.
 */
export function configureApplication(app: NestExpressApplication): void {
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  // Waveform peaks are sent as JSON and can exceed Express's 100 KB default.
  app.useBodyParser('json', { limit: '2mb' });
}
