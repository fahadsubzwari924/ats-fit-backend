import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../../database/entities/user.entity';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { UserService } from '../user.service';
import { UserMeResponseDto } from '../dtos/user-me-response.dto';

/**
 * Account details the user edits themselves. Changes the account only: the
 * name on the user's resume stays as written in their file.
 */
@Injectable()
export class AccountProfileService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly userService: UserService,
  ) {}

  /** `fullName` arrives trimmed and validated (UpdateProfileDto). */
  async renameAccount(
    userId: string,
    fullName: string,
  ): Promise<UserMeResponseDto> {
    const result = await this.userRepository.update(
      { id: userId, is_active: true },
      { full_name: fullName },
    );
    if (!result.affected) {
      throw new NotFoundException('User not found', ERROR_CODES.USER_NOT_FOUND);
    }
    return this.userService.getCurrentUser(userId);
  }
}
