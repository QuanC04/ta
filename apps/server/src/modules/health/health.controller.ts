import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { HealthService } from './health.service.js';

@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /** Open: the app calls it to wake a sleeping server (Render) before asking for anything. */
  @Public()
  @Get()
  getHello(): string {
    return this.healthService.getHello();
  }
}
