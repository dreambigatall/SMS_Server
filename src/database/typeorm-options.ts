import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { join } from 'path';

export function buildTypeOrmOptions(
  config: ConfigService,
): TypeOrmModuleOptions {
  const isProd = config.get<string>('NODE_ENV') === 'production';

  return {
    type: 'postgres',
    host: config.getOrThrow<string>('DB_HOST'),
    port: config.getOrThrow<number>('DB_PORT'),
    username: config.getOrThrow<string>('DB_USERNAME'),
    password: config.getOrThrow<string>('DB_PASSWORD'),
    database: config.getOrThrow<string>('DB_DATABASE'),
    entities: [
      join(
        process.cwd(),
        isProd ? 'dist/**/*.entity.js' : 'src/**/*.entity.ts',
      ),
    ],
    migrations: [
      join(
        process.cwd(),
        isProd
          ? 'dist/database/migrations/*.js'
          : 'src/database/migrations/*.ts',
      ),
    ],
    synchronize: config.get<boolean>('TYPEORM_SYNCHRONIZE') ?? false,
    logging: config.get<boolean>('TYPEORM_LOGGING') ?? false,
  };
}
