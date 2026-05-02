import { Injectable } from '@nestjs/common';

@Injectable()
export class SoftDeleteService {
  getDeletedAt() {
    return new Date();
  }
}
