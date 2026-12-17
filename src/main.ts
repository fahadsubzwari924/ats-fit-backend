import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import {
  ValidationPipe,
  VersioningType,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { ValidationError } from 'class-validator';
import { ResponseService } from './shared/modules/response/response.service';
import { ResponseInterceptor } from './shared/modules/response/response.interceptor';
import { AllExceptionsFilter } from './shared/modules/response/exception.filter';
import { RequestIdMiddleware } from './shared/modules/response/request-id.middleware';
import { Request, Response, NextFunction } from 'express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { parseCorsOrigins } from './config/cors-origins';
import { TRUSTED_PROXY_HOPS } from './config/trusted-proxy';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });

  // Railway puts exactly one proxy in front of the app. Trusting one hop
  // makes req.ip the address that proxy saw (the last X-Forwarded-For
  // entry), which a client can't forge by sending its own header.
  app.set('trust proxy', TRUSTED_PROXY_HOPS);

  // Enable graceful shutdown for Cloud Run
  app.enableShutdownHooks();

  // Only the origins listed in CORS_ORIGIN (the app and the website) may call the API
  app.enableCors({
    origin: parseCorsOrigins(process.env.CORS_ORIGIN),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'Idempotency-Key',
      'X-Resume-Generation-Id',
      'X-Filename',
      'X-Tailoring-Mode',
      'X-Keywords-Added',
      'X-Sections-Optimized',
      'X-Achievements-Quantified',
      'X-Optimization-Confidence',
      'X-Match-Score-Before',
      'X-Match-Score-After',
      'X-Match-Score-Delta',
      'X-Ats-Checks-Passed',
      'X-Ats-Checks-Total',
      'X-Bullets-Quantified-Before',
      'X-Bullets-Quantified-After',
      'X-Bullets-Quantified-Total',
    ],
    exposedHeaders: [
      'X-Resume-Generation-Id',
      'X-Filename',
      'X-Tailoring-Mode',
      'X-Keywords-Added',
      'X-Sections-Optimized',
      'X-Achievements-Quantified',
      'X-Optimization-Confidence',
      'X-Match-Score',
      'X-Match-Score-Before',
      'X-Match-Score-After',
      'X-Match-Score-Delta',
      'X-Ats-Checks-Passed',
      'X-Ats-Checks-Total',
      'X-Bullets-Quantified-Before',
      'X-Bullets-Quantified-After',
      'X-Bullets-Quantified-Total',
      'X-Changes-Total',
      'X-Relevance-Score',
      'X-Relevance-Verdict',
      'X-Relevance-Cache-Hit',
      'X-Relevance-Block',
      'Content-Disposition',
    ],
    credentials: true,
  });

  app.setGlobalPrefix('api');

  // --- Swagger setup ---
  const config = new DocumentBuilder()
    .setTitle('Tairly API')
    .setDescription('API documentation for Tairly Backend')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);
  // --- End Swagger setup ---

  // Resolve ResponseService instance
  const responseService = await app.resolve(ResponseService);

  // Global validation pipe for request validation
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      enableDebugMessages: true,
      disableErrorMessages: false,
      validateCustomDecorators: true,
      skipMissingProperties: false,
      skipNullProperties: false,
      skipUndefinedProperties: false,
      exceptionFactory: (validationErrors: ValidationError[] = []) => {
        return new BadRequestException({
          message: 'Validation failed',
          errors: validationErrors,
        });
      },
    }),
  );

  // Global response interceptor to wrap success responses
  app.useGlobalInterceptors(new ResponseInterceptor(responseService));

  // Global exception filter to format error responses
  app.useGlobalFilters(new AllExceptionsFilter(responseService));

  // Global middleware to assign request IDs
  const requestIdMiddleware = new RequestIdMiddleware(responseService);
  app.use((req: Request, res: Response, next: NextFunction) => {
    requestIdMiddleware.use(req, res, next);
  });

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  // Railway injects PORT at runtime; default to 3000 for local dev.
  // Coerce to number — string PORT can cause subtle issues with some Node versions.
  const port = Number(process.env.PORT) || 3000;
  await app.listen(port, '0.0.0.0');
  logger.log(`🚀 Application is running on port ${port}`);

  // Ngrok setup for local development only
  await setupNgrokTunnel(port, logger);
}

/**
 * Setup Ngrok tunnel for local development
 * Only runs when ENABLE_NGROK=true and NODE_ENV is 'development' or 'local'
 */
async function setupNgrokTunnel(port: number | string, logger: Logger) {
  logger.log(`ENV: ${process.env.NODE_ENV}`);
  const isLocalDevelopment =
    process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'local';
  const enableNgrok = process.env.ENABLE_NGROK === 'true';

  if (!isLocalDevelopment || !enableNgrok) {
    logger.log('Ngrok tunnel disabled (not in local development mode)');
    return;
  }

  if (!process.env.NGROK_AUTH_TOKEN) {
    logger.warn(
      'NGROK_AUTH_TOKEN not set. Skipping ngrok tunnel setup. Set ENABLE_NGROK=true and NGROK_AUTH_TOKEN to enable.',
    );
    return;
  }

  try {
    // Dynamically import ngrok only when needed
    const { authtoken, forward } = await import('@ngrok/ngrok');

    await authtoken(process.env.NGROK_AUTH_TOKEN);
    const tunnel = await forward({ addr: port });

    const tunnelUrl = tunnel.url();
    logger.log(`✅ Ngrok tunnel established: ${tunnelUrl}`);
    logger.log(
      `📱 Webhook URL for Creem dashboard: ${tunnelUrl}/api/v1/subscriptions/payment-confirmation`,
    );
  } catch (error) {
    logger.error('Failed to setup ngrok tunnel:', error);
    logger.warn('Application will continue without ngrok tunnel');
  }
}

// Surface any silent bootstrap failures (e.g. listen() rejections) instead of
// letting the process exit cleanly with no log output.
process.on('unhandledRejection', (reason) => {
  console.error('[Bootstrap] Unhandled rejection:', reason);
  process.exit(1);
});

bootstrap().catch((err) => {
  console.error('[Bootstrap] Fatal error during bootstrap:', err);
  process.exit(1);
});
