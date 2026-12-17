import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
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
import { BadRequestException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { CustomerPortalService } from '../services/customer-portal.service';
import { CustomerPortalLink } from '../interfaces/customer-portal.interface';

/** "Manage payment and receipts" on the Payments tab. */
@ApiTags('Subscriptions')
@Controller('subscriptions')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class CustomerPortalController {
  constructor(private readonly customerPortalService: CustomerPortalService) {}

  @Post('customer-portal')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Link to Creem's billing page (card, receipts) for the user",
  })
  @ApiResponse({ status: 200, description: '{ url }, made on each call' })
  @ApiResponse({
    status: 409,
    description: 'NO_PAYMENT_ACCOUNT - the user has never paid through Creem',
  })
  async createCustomerPortalLink(
    @Req() request: RequestWithUserContext,
  ): Promise<CustomerPortalLink> {
    const userId = request?.userContext?.userId;
    if (!userId) {
      throw new BadRequestException(
        'User authentication required',
        ERROR_CODES.AUTHENTICATION_REQUIRED,
      );
    }
    return this.customerPortalService.createPortalLink(userId);
  }
}
