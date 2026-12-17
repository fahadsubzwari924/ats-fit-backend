import { Body, Controller, Patch, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { AccountProfileService } from '../services/account-profile.service';
import { UpdateProfileDto } from '../dtos/update-profile.dto';
import { UserMeResponseDto } from '../dtos/user-me-response.dto';

/** The signed-in user's own account details. */
@ApiTags('Users')
@Controller('users/me')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AccountProfileController {
  constructor(private readonly accountProfileService: AccountProfileService) {}

  @Patch()
  @ApiOperation({
    summary: "Change the signed-in user's name",
    description:
      'Body { full_name }: trimmed, 2–100 characters; it cannot be cleared. Any other field is rejected (400). Changes the account only, not the resume.',
  })
  @ApiResponse({ status: 200, description: 'The /users/me payload' })
  @ApiResponse({ status: 400, description: 'Invalid or extra field' })
  updateProfile(
    @Req() request: RequestWithUserContext,
    @Body() dto: UpdateProfileDto,
  ): Promise<UserMeResponseDto> {
    return this.accountProfileService.renameAccount(
      request.userContext.userId,
      dto.full_name,
    );
  }
}
