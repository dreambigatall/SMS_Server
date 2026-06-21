import { RecordStatus } from '../enums/record-status.enum';
import { AppErrorCodes } from '../errors/app-error-codes';
import { AppBadRequestException } from '../errors/app-exceptions';

const allowedTransitions: Record<RecordStatus, RecordStatus[]> = {
  [RecordStatus.PENDING]: [RecordStatus.ACTIVE, RecordStatus.REVOKED],
  [RecordStatus.ACTIVE]: [RecordStatus.SUSPENDED, RecordStatus.REVOKED],
  [RecordStatus.SUSPENDED]: [RecordStatus.ACTIVE, RecordStatus.REVOKED],
  [RecordStatus.REVOKED]: [],
  [RecordStatus.APPROVED]: [],
};

export function assertValidStatusTransition(
  current: RecordStatus,
  next: RecordStatus,
  entityName: string,
) {
  if (current === next) return;
  if (!allowedTransitions[current]?.includes(next)) {
    throw new AppBadRequestException(
      `Invalid ${entityName} status transition: ${current} -> ${next}`,
      AppErrorCodes.INVALID_STATUS_TRANSITION,
      { entityName, current, next },
    );
  }
}
