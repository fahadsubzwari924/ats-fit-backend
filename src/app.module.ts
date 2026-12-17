import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bull';
import { DatabaseModule } from './database/database.module';
import { validationSchema } from './config/validation.schema';
import { AuthModule } from './modules/auth/auth.module';
import { ResumeTailoringModule } from './modules/resume-tailoring/resume-tailoring.module';
import { BatchTailoringV2Module } from './modules/resume-tailoring/batch-tailoring-v2/batch-tailoring-v2.module';
import { GenerationDetailModule } from './modules/resume-tailoring/generation-detail/generation-detail.module';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './modules/auth/jwt.guard';
import { SharedModule } from './shared/shared.module';
import { AtsMatchModule } from './modules/ats-match/ats-match.module';
import { UserModule } from './modules/user/user.module';
import { RateLimitModule } from './modules/rate-limit/rate-limit.module';
import { JobApplicationModule } from './modules/job-application/job-application.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { QueueModule } from './modules/queue/queue.module';

import { RateLimitGuard } from './modules/rate-limit/rate-limit.guard';
import { UserContextMiddleware } from './shared/middlewares/user-context.middleware';
import { HealthModule } from './health/health.module';
import { SubscriptionModule } from './modules/subscription/subscription.module';
import { BetaAccessModule } from './modules/beta-access/beta-access.module';
import { ContactModule } from './modules/contact/contact.module';
import { JobRelevanceModule } from './modules/job-relevance/job-relevance.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath:
        process.env.NODE_ENV === 'production'
          ? 'src/config/.env.prod'
          : 'src/config/.env.dev',
      validationSchema,
    }),
    // Configure Bull globally with Redis
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        redis: {
          host: configService.get<string>('REDIS_HOST', 'localhost'),
          port: configService.get<number>('REDIS_PORT', 6379),
          password: configService.get<string>('REDIS_PASSWORD') || undefined,
          db: configService.get<number>('REDIS_DB', 0),
        },
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
          removeOnComplete: 100,
          removeOnFail: 50,
        },
      }),
      inject: [ConfigService],
    }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    AuthModule,
    ResumeTailoringModule,
    BatchTailoringV2Module,
    GenerationDetailModule,
    SharedModule,
    AtsMatchModule,
    UserModule,
    RateLimitModule,
    JobApplicationModule,
    JobsModule,
    QueueModule,
    HealthModule,
    SubscriptionModule,
    BetaAccessModule,
    ContactModule,
    JobRelevanceModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
    Reflector,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(UserContextMiddleware).forRoutes('*'); // Apply middleware globally
  }
}
