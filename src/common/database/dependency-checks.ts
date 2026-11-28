import { DataSource } from 'typeorm';
import { AppErrorCodes } from '../errors/app-error-codes';
import { AppBadRequestException } from '../errors/app-exceptions';

export type DependencyCheck = {
  name: string;
  table: string;
  column?: string;
  where?: string;
  params?: unknown[];
};

export async function assertNoDependencies(
  dataSource: DataSource,
  checks: DependencyCheck[],
  message: string,
) {
  const counts = await Promise.all(
    checks.map(async (check) => {
      const where = check.where ?? `"${check.column}" = $1`;
      const params = check.params ?? [];
      const result = await dataSource.query(
        `SELECT COUNT(*)::int AS count FROM "${check.table}" WHERE ${where}`,
        params,
      );
      return Number(result[0]?.count ?? 0);
    }),
  );

  const dependencies = checks
    .filter((_, index) => counts[index] > 0)
    .map((check) => check.name);

  if (dependencies.length) {
    throw new AppBadRequestException(message, AppErrorCodes.DEPENDENCY_EXISTS, {
      dependencies,
    });
  }
}
