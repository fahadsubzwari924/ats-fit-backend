import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { BadRequestException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { SubscriptionOverviewService } from '../services/subscription-overview.service';
import { SubscriptionOverview } from '../interfaces/subscription-overview.interface';

@ApiTags('Subscriptions')
@Controller('subscriptions')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SubscriptionOverviewController {
  constructor(
    private readonly subscriptionOverviewService: SubscriptionOverviewService,
  ) {}

  @Get('me')
  @ApiOperation({
    summary: "Signed-in user's subscription, plan source and checkout state",
  })
  @ApiResponse({ status: 200, description: 'Subscription overview' })
  async getMySubscription(
    @Req() request: RequestWithUserContext,
  ): Promise<SubscriptionOverview> {
    const userId = request?.userContext?.userId;
    if (!userId) {
      throw new BadRequestException(
        'User authentication required',
        ERROR_CODES.AUTHENTICATION_REQUIRED,
      );
    }
    return this.subscriptionOverviewService.getOverview(userId);
  }
}
