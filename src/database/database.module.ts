import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { buildTypeOrmOptions } from './typeorm-options';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...buildTypeOrmOptions(config),
        // In dev, TS is compiled as ESM (module=nodenext). Avoid glob-loading
        // raw `src/**/*.entity.ts` at runtime; instead use entities registered
        // via `TypeOrmModule.forFeature(...)` across modules.
        autoLoadEntities: true,
        entities: [],
        migrations: [],
      }),
    }),
  ],
})
export class DatabaseModule {}
