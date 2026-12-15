import { Module } from '@nestjs/common';
import { ContactController } from './contact.controller';
import { ContactService } from './contact.service';
import { ContactThrottleService } from './contact-throttle.service';

@Module({
  controllers: [ContactController],
  providers: [ContactService, ContactThrottleService],
})
export class ContactModule {}
