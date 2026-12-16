import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  /** Open: the app calls it to wake a sleeping server (Render) before asking for anything. */
  @Public()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
