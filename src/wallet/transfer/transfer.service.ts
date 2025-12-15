import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { v4 as uuid } from 'uuid';
import Redis from 'ioredis';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { WalletService } from '../wallet.service';
import { ApplicationEvent, EmailTemplates } from 'src/utility/enums/enum';
import { UtilService } from 'src/utility/utilFunc.service';
import { InitiateTransferDto, VerifyTransferDto } from '../dto/transfer.dto';
import { EmailOptions } from 'src/interface/interface';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from 'src/user/entities/user.entity';
import { DataSource, Repository } from 'typeorm';
import { EmailService } from 'src/utility/email/email.service';

@Injectable()
export class TransferService {
  constructor(
    private readonly dataSource: DataSource,

    @Inject('REDIS_CLIENT') private redis: Redis,
    private eventEmitter: EventEmitter2,

    @InjectRepository(User)
    private userRepository: Repository<User>,

    private walletService: WalletService,

    private utilService: UtilService,

    private readonly emailService: EmailService,
  ) {}

  @OnEvent(ApplicationEvent.TRANSFER_APPROVED)
  async handle(transferId: string) {
    const data = await this.redis.get(`pending-transfer:${transferId}`);
    if (!data) return;

    const transfer = JSON.parse(data);

    const details = {
      description: transfer.description,
      amount: transfer.amount,
      referenceId: transfer.referenceId,
    };

    await this.dataSource.transaction(async (manager) => {
      const debitRes = await this.walletService.debit(
        transfer.fromUser,
        details,
        manager,
      );

      if (debitRes.alreadyProcessed) {
        return debitRes;
      }

      const creditRes = await this.walletService.credit(
        transfer.toUserAccountNumber,
        details,
        manager,
      );

      if (creditRes.alreadyProcessed) {
        await this.walletService.reverseTransaction(
          details.referenceId,
          manager,
        );
        return { message: 'Error with credit, debit reversed.' };
      }
    });
    await this.redis.del(`pending-transfer:${transferId}`);
  }

  async verifyTransfer(dto: VerifyTransferDto) {
    const data = await this.redis.get(`pending-transfer:${dto.transferId}`);
    if (!data) {
      throw new BadRequestException('Transfer expired or not found');
    }

    const parsed = JSON.parse(data);

    if (parsed.otp !== dto.otp) {
      throw new BadRequestException('Invalid OTP');
    }

    // Emit event for debit and credit
    this.eventEmitter.emit(ApplicationEvent.TRANSFER_APPROVED, dto.transferId);

    return { message: 'Transfer approved and processing' };
  }

  async initiateTransfer(user_id: number, dto: InitiateTransferDto) {
    const transferId = uuid();
    const otp = this.utilService.generateOtp();

    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.pin')
      .where('user.id = :id', { id: user_id })
      .getOne();

    if (!(await this.walletService.validatePin(user.pin, dto.pin))) {
      throw new BadRequestException('wrong pin');
    }

    const recieptient = await this.userRepository.findOne({
      where: { accountNumber: dto.toUserAccountNumber },
    });

    if (!recieptient) {
      throw new NotFoundException('No User with that account number');
    }

    const referenceId = this.utilService.generateReferenceId();

    const result = await this.redis.set(
      `pending-transfer:${transferId}`,
      JSON.stringify({
        fromUser: user_id,
        toUserAccountNumber: dto.toUserAccountNumber,
        amount: dto.amount,
        description: dto.description,
        otp,
        referenceId,
      }),
      'EX',
      300,
    );

    const emailOptions: EmailOptions = {
      subject: 'Bullafric - Verify It is really you',
      template: EmailTemplates.TRANSFER_INITIATION,
      recipient: user.email.toLowerCase(),
      firstName: user.firstName,
      param: otp,
      transferId: transferId,
    };

    const emailSent = await this.emailService.sendMail(emailOptions);
    if (!emailSent) {
      console.error(`Failed to send signup email to user: ${user.email}`);
    }

    return { message: 'OTP sent', transferId };
  }
}
