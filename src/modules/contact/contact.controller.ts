import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  ValidationPipe,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../auth/decorators/public.decorator';
import { ContactService } from './contact.service';
import { SubmitContactDto } from './dto/submit-contact.dto';

@ApiTags('contact')
@Controller('contact')
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  @Public()
  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit a contact form message' })
  @ApiResponse({ status: 200, description: 'Message received' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 429, description: 'Too many requests' })
  async submit(
    @Body(new ValidationPipe({ whitelist: true })) dto: SubmitContactDto,
    @Req() req: Request,
  ): Promise<{ message: string }> {
    // Railway sets X-Real-IP itself; a visitor can write X-Forwarded-For
    const clientIp = req.get('x-real-ip') ?? req.ip ?? 'unknown';
    await this.contactService.submit(dto, clientIp);
    return {
      message:
        'Your message has been received. We will be in touch within 2 business days.',
    };
  }
}
