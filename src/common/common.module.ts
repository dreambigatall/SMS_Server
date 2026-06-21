import { Module, Global } from '@nestjs/common';
import { PaginationService } from './services/pagination.service';
import { RateLimitGuard } from './rate-limit/rate-limit.guard';

@Global()
@Module({
  providers: [PaginationService, RateLimitGuard],
  exports: [PaginationService, RateLimitGuard],
})
export class CommonModule {}
