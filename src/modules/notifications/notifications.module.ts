import { Module } from '@nestjs/common';
import { NotificationDispatchService } from './notification-dispatch.service';

@Module({
  providers: [NotificationDispatchService],
  exports: [NotificationDispatchService],
})
export class NotificationsModule {}
