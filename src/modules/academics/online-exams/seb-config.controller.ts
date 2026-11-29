import { Controller, Get, Param, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { RateLimit } from '../../../common/rate-limit/rate-limit.decorator';
import { RateLimitGuard } from '../../../common/rate-limit/rate-limit.guard';
import { OnlineExamAttemptsService } from './services/online-exam-attempts.service';

/**
 * Public download of an exam's .seb file. SEB fetches this itself after the
 * student clicks a sebs:// link, so there is no Authorization header; access
 * is controlled by the short-lived signed token in the path.
 */
@Controller('seb')
export class SebConfigController {
  constructor(private readonly attempts: OnlineExamAttemptsService) {}

  @Get('config/:file')
  @UseGuards(RateLimitGuard)
  @RateLimit({ name: 'seb_config_download', max: 60, windowMs: 5 * 60 * 1000 })
  async download(@Param('file') file: string, @Res() res: Response) {
    const config = await this.attempts.getSebConfigFile(file);
    const safeName = config.fileName.replace(/[^\w.-]+/g, '_');
    res
      .status(200)
      .set({
        'Content-Type': 'application/seb',
        'Content-Disposition': `attachment; filename="${safeName}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      .send(config.content);
  }
}
