import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ApiResponseInterceptor } from './common/http/api-response.interceptor';
import { ApiExceptionFilter } from './common/http/api-exception.filter';
import { buildCorsOptions } from './config/cors';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  app.enableShutdownHooks();

  // Lets request.ip reflect the real client behind N reverse proxies, and
  // stops clients from spoofing their IP through X-Forwarded-For otherwise.
  const trustProxyHops = config.get<number>('TRUST_PROXY_HOPS') ?? 0;
  app.set('trust proxy', trustProxyHops > 0 ? trustProxyHops : false);

  app.use(helmet());
  app.enableCors(
    buildCorsOptions(
      config.get<string>('CORS_ORIGINS'),
      config.get<string>('NODE_ENV') === 'production',
    ),
  );

  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const reflector = app.get(Reflector);
  app.useGlobalInterceptors(new ApiResponseInterceptor(reflector));
  app.useGlobalFilters(new ApiExceptionFilter());

  await app.listen(config.get<number>('PORT') ?? 3000);
}
bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
