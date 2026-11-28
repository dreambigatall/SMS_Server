import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel } from './enums/notification-channel.enum';
import { NotificationEventType } from './enums/notification-event-type.enum';

export type NotificationDispatchJob = {
  eventType: NotificationEventType;
  channel: NotificationChannel;
  schoolId: string;
  recipientUserId?: string;
  parentProfileId?: string;
  studentId?: string;
  referenceId?: string;
  payload?: Record<string, unknown>;
};

/**
 * Placeholder for future email/SMS/push delivery.
 * Sprint A only bootstraps this service; no outbound messages are sent.
 */
@Injectable()
export class NotificationDispatchService {
  private readonly logger = new Logger(NotificationDispatchService.name);

  async enqueue(_job: NotificationDispatchJob): Promise<{ queued: false }> {
    this.logger.debug(
      'Notification dispatch is not enabled yet; job ignored until Sprint B.',
    );
    return { queued: false };
  }

  async processPendingJobs(): Promise<{ processed: 0 }> {
    return { processed: 0 };
  }
}
