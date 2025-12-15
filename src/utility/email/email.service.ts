import { MailerService } from '@nestjs-modules/mailer';
import { Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { EmailOptions } from 'src/interface/interface';

@Injectable()
export class EmailService {
  constructor(private readonly mailService: MailerService) {}

  async sendMail(options: EmailOptions): Promise<boolean> {
    console.log('SMTP_HOST:', process.env.SMTP_HOST);
    console.log('SMTP_PORT:', process.env.SMTP_PORT);
    console.log('SMTP_USER:', process.env.SMTP_USER);
    try {
      await this.mailService.sendMail({
        to: options.recipient,
        subject: options.subject,
        template: options?.template,
        context: {
          subject: options?.subject,
          param: options?.param,
          firstName: options?.firstName,
          transferId: options?.transferId,
          amount: options?.amount,
          total_balance: options?.total_balance,
        },
      });
      console.log(`✅ Email sent successfully to: ${options.recipient}`);
      return true;
    } catch (error) {
      console.error('failed to send email =>', error);
      throw new Error(`Failed to send email => ${error}`);
    }
  }
}
