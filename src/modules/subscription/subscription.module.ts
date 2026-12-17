import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { SubscriptionController } from './controllers/subscription.controller';
import { SubscriptionService } from './services/subscription.service';
import { SubscriptionOverviewController } from './controllers/subscription-overview.controller';
import { SubscriptionOverviewService } from './services/subscription-overview.service';
import { SubscriptionPlanService } from './services/subscription-plan.service';
import { PaymentService } from '../../shared/services/payment.service';
import { CreemService } from './externals/services/creem.service';
import { CreemPaymentGateway } from './externals/gateways/creem-payment.gateway';
import { PaymentGatewayFactory } from './externals/factories/payment-gateway.factory';
import { UserSubscription } from '../../database/entities/user-subscription.entity';
import { UserModule } from '../user/user.module';
import { SubscriptionPlan } from '../../database/entities/subscription-plan.entity';
import { PaymentHistory } from '../../database/entities/payment-history.entity';
import { PAYMENT_GATEWAY_TOKEN } from './externals/interfaces/payment-gateway.interface';
import { PaymentHistoryService } from './services/payment-history.service';
import { PaymentListService } from './services/payment-list.service';
import { CustomerPortalController } from './controllers/customer-portal.controller';
import { CustomerPortalService } from './services/customer-portal.service';
import { PricingModule } from './pricing/pricing.module';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      UserSubscription,
      SubscriptionPlan,
      PaymentHistory,
    ]),
    UserModule, // Import UserModule to access UserService
    PricingModule,
  ],
  controllers: [
    SubscriptionController,
    SubscriptionOverviewController,
    CustomerPortalController,
  ],
  providers: [
    // Core Services
    SubscriptionService,
    SubscriptionPlanService,
    SubscriptionOverviewService,

    // Payment Services
    PaymentService,
    PaymentHistoryService,
    PaymentListService,
    CustomerPortalService,
    PaymentGatewayFactory,

    // Payment Gateway Implementations
    CreemService,
    CreemPaymentGateway,

    // Factory Provider for Payment Gateway
    {
      provide: PAYMENT_GATEWAY_TOKEN,
      useFactory: (factory: PaymentGatewayFactory) =>
        factory.createPaymentGateway(),
      inject: [PaymentGatewayFactory],
    },
  ],
  exports: [
    SubscriptionService,
    SubscriptionPlanService,
    PaymentService,
    PAYMENT_GATEWAY_TOKEN,
  ],
})
export class SubscriptionModule {}
