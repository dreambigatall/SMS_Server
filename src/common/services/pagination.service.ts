import { Injectable } from '@nestjs/common';
import { SelectQueryBuilder, ObjectLiteral } from 'typeorm';
import { PaginationQueryDto, PaginatedResponse } from '../dtos/pagination.dto';

export type PaginateOptions = {
  /** When `pagination.sortBy` is omitted, order by this column (e.g. `user.createdAt`). */
  defaultSortBy?: string;
};

@Injectable()
export class PaginationService {
  async paginate<T extends ObjectLiteral>(
    queryBuilder: SelectQueryBuilder<T>,
    pagination: PaginationQueryDto,
    options?: PaginateOptions,
  ): Promise<PaginatedResponse<T>> {
    const { page = 1, limit = 20, sortBy, sortOrder = 'DESC' } = pagination;
    const orderColumn = sortBy ?? options?.defaultSortBy;

    const total = await queryBuilder.getCount();

    if (orderColumn) {
      queryBuilder.orderBy(orderColumn, sortOrder);
    }

    queryBuilder.skip((page - 1) * limit).take(limit);

    const data = await queryBuilder.getMany();
    const totalPages = Math.ceil(total / limit);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }
}
