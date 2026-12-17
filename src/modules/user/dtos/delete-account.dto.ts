import { Equals, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ACCOUNT_DELETION_CONFIRMATION } from '../../../shared/constants/account-deletion.constants';

/** DELETE /users/me: the word the user typed in the delete dialog. */
export class DeleteAccountDto {
  @ApiProperty({ example: ACCOUNT_DELETION_CONFIRMATION })
  @IsString({ message: 'Type DELETE to confirm.' })
  @Equals(ACCOUNT_DELETION_CONFIRMATION, {
    message: 'Type DELETE to confirm.',
  })
  confirm: string;
}
