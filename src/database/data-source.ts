import 'dotenv/config';
import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { DataSourceOptions } from 'typeorm';
import { buildTypeOrmOptions } from './typeorm-options';

// Used by TypeORM CLI for migrations.
// We keep it in TS and run it via ts-node with a dedicated tsconfig.
const config = new ConfigService({
  NODE_ENV: process.env.NODE_ENV,
  DB_HOST: process.env.DB_HOST,
  DB_PORT: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
  DB_USERNAME: process.env.DB_USERNAME,
  DB_PASSWORD: process.env.DB_PASSWORD,
  DB_DATABASE: process.env.DB_DATABASE,
  TYPEORM_SYNCHRONIZE: process.env.TYPEORM_SYNCHRONIZE,
  TYPEORM_LOGGING: process.env.TYPEORM_LOGGING,
});

const options = buildTypeOrmOptions(config);

export default new DataSource({
  ...(options as unknown as DataSourceOptions),
} satisfies DataSourceOptions);
