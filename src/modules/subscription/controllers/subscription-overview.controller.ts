import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import {
  BadRequestException,
  ForbiddenException,
} from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { SubscriptionOverviewService } from '../services/subscription-overview.service';
import { PaymentListService } from '../services/payment-list.service';
import { SubscriptionOverview } from '../interfaces/subscription-overview.interface';
import { PaymentList } from '../interfaces/payment-list.interface';
import { PaymentListResponseDto } from '../dtos/payment-list-response.dto';

/** Read-only billing views for the signed-in user (Plan and Payments tabs). */
@ApiTags('Subscriptions')
@Controller('subscriptions')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SubscriptionOverviewController {
  constructor(
    private readonly subscriptionOverviewService: SubscriptionOverviewService,
    private readonly paymentListService: PaymentListService,
  ) {}

  @Get('me')
  @ApiOperation({
    summary: "Signed-in user's subscription, plan source and checkout state",
  })
  @ApiResponse({ status: 200, description: 'Subscription overview' })
  async getMySubscription(
    @Req() request: RequestWithUserContext,
  ): Promise<SubscriptionOverview> {
    return this.subscriptionOverviewService.getOverview(
      this.requireUserId(request),
    );
  }

  @Get('payment-history')
  @ApiOperation({
    summary: "Signed-in user's charges, failed charges and refunds",
  })
  @ApiResponse({ status: 200, type: PaymentListResponseDto })
  async getMyPayments(
    @Req() request: RequestWithUserContext,
  ): Promise<PaymentList> {
    return this.paymentListService.getPaymentList(this.requireUserId(request));
  }

  /** Same list; only ever for the caller's own id (IDOR guard). */
  @Get('user/payment-history/:userId')
  @ApiOperation({ summary: 'Payments list for the signed-in user, by id' })
  @ApiResponse({ status: 200, type: PaymentListResponseDto })
  @ApiResponse({ status: 403, description: 'Not your payments' })
  async getUserPayments(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Req() request: RequestWithUserContext,
  ): Promise<PaymentList> {
    if (userId !== this.requireUserId(request)) {
      throw new ForbiddenException(
        'You do not own this resource',
        ERROR_CODES.FORBIDDEN,
      );
    }
    return this.paymentListService.getPaymentList(userId);
  }

  private requireUserId(request: RequestWithUserContext): string {
    const userId = request?.userContext?.userId;
    if (!userId) {
      throw new BadRequestException(
        'User authentication required',
        ERROR_CODES.AUTHENTICATION_REQUIRED,
      );
    }
    return userId;
  }
}
