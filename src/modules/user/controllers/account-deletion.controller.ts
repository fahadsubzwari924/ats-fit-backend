import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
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
import { AccountDeletionService } from '../services/account-deletion.service';
import { DeleteAccountDto } from '../dtos/delete-account.dto';

/** Deleting the signed-in user's own account (TODO 10). */
@ApiTags('Users')
@Controller('users/me')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AccountDeletionController {
  constructor(
    private readonly accountDeletionService: AccountDeletionService,
  ) {}

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Delete the signed-in user's account",
    description:
      'Body { confirm: "DELETE" }. Deletes the account, resumes, tailored resumes, letters and applications at once; payment records are kept without name or email. Signs out everywhere: the token stops working. A cancelled Pro with paid days left is allowed (those days end); a paused Pro is cancelled at Creem first. Sends one confirmation email.',
  })
  @ApiResponse({ status: 204, description: 'Account deleted' })
  @ApiResponse({ status: 400, description: 'confirm is not "DELETE"' })
  @ApiResponse({
    status: 409,
    description: 'ERR_CANCEL_PRO_FIRST: Pro renews or is retrying a payment',
  })
  @ApiResponse({
    status: 502,
    description:
      'ERR_PAUSED_PRO_CANCEL_FAILED: a paused Pro could not be cancelled at Creem; nothing was deleted',
  })
  deleteAccount(
    @Req() request: RequestWithUserContext,
    @Body() _confirmation: DeleteAccountDto,
  ): Promise<void> {
    return this.accountDeletionService.deleteAccount(
      request.userContext.userId,
    );
  }
}
