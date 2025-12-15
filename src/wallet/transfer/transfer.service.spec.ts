import { Test, TestingModule } from '@nestjs/testing';
import { TransferService } from './transfer.service';
import { WalletService } from '../wallet.service';
import { UtilService } from 'src/utility/utilFunc.service';
import { EmailService } from 'src/utility/email/email.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Redis from 'ioredis';
import { User } from 'src/user/entities/user.entity';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { v4 as uuid } from 'uuid';
import { InitiateTransferDto, VerifyTransferDto } from '../dto/transfer.dto';

describe('TransferService', () => {
  let service: TransferService;
  let redis: Redis;
  let walletService: WalletService;
  let utilService: UtilService;
  let emailService: EmailService;
  let eventEmitter: EventEmitter2;
  let userRepository: any;

  const mockRepository = () => ({
    createQueryBuilder: jest.fn(),
    findOne: jest.fn(),
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransferService,
        {
          provide: 'REDIS_CLIENT',
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
          },
        },
        {
          provide: WalletService,
          useValue: {
            debit: jest.fn(),
            credit: jest.fn(),
            validatePin: jest.fn(),
          },
        },
        {
          provide: UtilService,
          useValue: {
            generateOtp: jest.fn().mockReturnValue('123456'),
          },
        },
        {
          provide: EmailService,
          useValue: {
            sendMail: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: EventEmitter2,
          useValue: { emit: jest.fn() },
        },

        {
          provide: getRepositoryToken(User),
          useFactory: mockRepository,
        },
      ],
    }).compile();

    service = module.get<TransferService>(TransferService);
    redis = module.get<Redis>('REDIS_CLIENT');
    walletService = module.get<WalletService>(WalletService);
    utilService = module.get<UtilService>(UtilService);
    emailService = module.get<EmailService>(EmailService);
    eventEmitter = module.get<EventEmitter2>(EventEmitter2);
    userRepository = module.get(getRepositoryToken(User));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('handle', () => {
    it('should debit and credit wallet and delete redis key', async () => {
      const transferId = 'abc';
      const data = {
        fromUser: 1,
        toUserAccountNumber: '123456',
        amount: 50,
        description: 'test',
        referenceId: 'abc123',
      };

      (redis.get as jest.Mock).mockResolvedValue(JSON.stringify(data));

      await service.handle(transferId);
      (walletService.debit as jest.Mock).mockResolvedValue({
        alreadyProcessed: false,
        wallet: { balance: 100 },
        user: { id: 1, email: 'test@example.com' },
      });
      (walletService.credit as jest.Mock).mockResolvedValue({
        alreadyProcessed: false,
        wallet: { balance: 150 },
        user: { id: 2, email: 'to@example.com' },
      });

      expect(walletService.debit).toHaveBeenCalledWith(
        data.fromUser,
        {
          amount: data.amount,
          description: data.description,
          referenceId: data.referenceId,
        },
        expect.anything(),
      );

      expect(walletService.credit).toHaveBeenCalledWith(
        data.toUserAccountNumber,
        {
          amount: data.amount,
          description: data.description,
          referenceId: data.referenceId,
        },
        expect.anything(),
      );
      expect(redis.del).toHaveBeenCalledWith(`pending-transfer:${transferId}`);
    });

    it('should do nothing if redis key does not exist', async () => {
      (redis.get as jest.Mock).mockResolvedValue(null);
      await expect(service.handle('abc')).resolves.toBeUndefined();
    });
  });

  describe('verifyTransfer', () => {
    it('should approve transfer if OTP is valid', async () => {
      const dto: VerifyTransferDto = { transferId: 'abc', otp: '123456' };
      const data = { otp: '123456' };
      (redis.get as jest.Mock).mockResolvedValue(JSON.stringify(data));

      const result = await service.verifyTransfer(dto);
      expect(eventEmitter.emit).toHaveBeenCalledTimes(2);
      expect(result.message).toBe('Transfer approved and processing');
    });

    it('should throw BadRequestException if OTP invalid', async () => {
      const dto: VerifyTransferDto = { transferId: 'abc', otp: 'wrong' };
      const data = { otp: '123456' };
      (redis.get as jest.Mock).mockResolvedValue(JSON.stringify(data));

      await expect(service.verifyTransfer(dto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException if transfer not found', async () => {
      const dto: VerifyTransferDto = { transferId: 'abc', otp: '123456' };
      (redis.get as jest.Mock).mockResolvedValue(null);

      await expect(service.verifyTransfer(dto)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('initiateTransfer', () => {
    it('should initiate transfer successfully', async () => {
      const dto: InitiateTransferDto = {
        toUserAccountNumber: '123456',
        amount: 100,
        description: 'Test transfer',
        pin: '1234',
      };

      const user = {
        id: 1,
        pin: 'hashed',
        email: 'a@b.com',
        firstName: 'John',
      };

      const mockQB: any = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(user),
      };
      userRepository.createQueryBuilder.mockReturnValue(mockQB);
      userRepository.findOne.mockResolvedValue({ accountNumber: '123456' });

      jest.spyOn(walletService, 'validatePin').mockResolvedValue(true);

      const result = await service.initiateTransfer(1, dto);

      expect(result.message).toBe('OTP sent');
      expect(result.transferId).toBeDefined();
      expect(redis.set).toHaveBeenCalled();
      expect(emailService.sendMail).toHaveBeenCalled();
    });

    it('should throw BadRequestException if pin invalid', async () => {
      const dto: InitiateTransferDto = {
        toUserAccountNumber: '123456',
        amount: 100,
        description: 'Test transfer',
        pin: '1234',
      };

      const user = {
        id: 1,
        pin: 'hashed',
        email: 'a@b.com',
        firstName: 'John',
      };
      const mockQB: any = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(user),
      };
      userRepository.createQueryBuilder.mockReturnValue(mockQB);
      userRepository.findOne.mockResolvedValue({ accountNumber: '123456' });

      jest.spyOn(walletService, 'validatePin').mockResolvedValue(false);

      await expect(service.initiateTransfer(1, dto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException if recipient not found', async () => {
      const dto: InitiateTransferDto = {
        toUserAccountNumber: '999999',
        amount: 100,
        description: 'Test transfer',
        pin: '1234',
      };

      const user = {
        id: 1,
        pin: 'hashed',
        email: 'a@b.com',
        firstName: 'John',
      };
      const mockQB: any = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(user),
      };
      userRepository.createQueryBuilder.mockReturnValue(mockQB);
      userRepository.findOne.mockResolvedValue(null);

      jest.spyOn(walletService, 'validatePin').mockResolvedValue(true);

      await expect(service.initiateTransfer(1, dto)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
