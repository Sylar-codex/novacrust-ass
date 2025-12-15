import { Injectable } from '@nestjs/common';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { UpdateNotificationDto } from './dto/update-notification.dto';
import { EmailOptions } from 'src/interface/interface';
import { ApplicationEvent, EmailTemplates } from 'src/utility/enums/enum';
import { OnEvent } from '@nestjs/event-emitter';
import { EmailService } from 'src/utility/email/email.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly emailService: EmailService) {}

  @OnEvent(ApplicationEvent.DEBIT_ALERT_NOTIFICATION)
  async handleDebitAlert({ user, final_amount, wallet }) {
    const emailOptions: EmailOptions = {
      subject: 'Debit Alert',
      template: EmailTemplates.DEBIT,
      recipient: user.email.toLowerCase(),
      firstName: user.firstName,
      amount: final_amount,
      total_balance: wallet.balance,
    };

    const emailSent = await this.emailService.sendMail(emailOptions);
    if (!emailSent) {
      console.error(`Failed to send signup email to user: ${user.email}`);
    }
  }

  @OnEvent(ApplicationEvent.CREDIT_ALERT_NOTIFICATION)
  async handleCreditAlert({ user, final_amount, wallet }) {
    const emailOptions: EmailOptions = {
      subject: 'Credit Alert',
      template: EmailTemplates.CREDIT,
      recipient: user.email.toLowerCase(),
      firstName: user.firstName,
      amount: final_amount,
      total_balance: wallet.balance,
    };

    const emailSent = await this.emailService.sendMail(emailOptions);
    if (!emailSent) {
      console.error(`Failed to send signup email to user: ${user.email}`);
    }
  }
}
