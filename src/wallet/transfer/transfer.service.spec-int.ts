import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import Redis from 'ioredis';
import { AppModule } from 'src/app.module';
import { TransferService } from './transfer.service';
import { WalletService } from '../wallet.service';
import { User } from 'src/user/entities/user.entity';
import { Wallet } from '../entities/wallet.entity';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import { Transaction } from '../entities/transaction.entity';
import { TransactionStatus, TransactionType } from 'src/utility/enums/enum';
import { OtpCode } from 'src/user/entities/otp.entity';
import { EmailService } from 'src/utility/email/email.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { generate } from 'rxjs';
import { UtilService } from 'src/utility/utilFunc.service';

jest.setTimeout(30000);

class MockEmailService {
  sendMail = jest.fn().mockResolvedValue(true);
}

const redisStore: Record<string, string> = {};

const mockRedis = {
  get: jest.fn((key: string) => Promise.resolve(redisStore[key] || null)),
  set: jest.fn((key: string, value: string) => {
    redisStore[key] = value;
    return Promise.resolve('OK');
  }),
  del: jest.fn((key: string) => {
    delete redisStore[key];
    return Promise.resolve(1);
  }),
  flushall: jest.fn(() => {
    for (const key in redisStore) delete redisStore[key];
    return Promise.resolve('OK');
  }),
  quit: jest.fn(() => Promise.resolve('OK')),
};

const mockEventEmitter = { emit: jest.fn() };
const mockUtilService = { generateOtp: jest.fn() };

describe('TransferService (Integration)', () => {
  let app: INestApplication;
  let transferService: TransferService;
  let walletService: WalletService;
  let userRepo: Repository<User>;
  let redisClient: Redis;

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: ':memory:',
          entities: [User, Wallet, Transaction, OtpCode],
          synchronize: true,
          extra: { supportBigInt: true },
        }),
        TypeOrmModule.forFeature([User, Wallet, Transaction, OtpCode]),
      ],
      providers: [
        WalletService,
        TransferService,
        { provide: EmailService, useClass: MockEmailService },
        { provide: 'REDIS_CLIENT', useValue: mockRedis },
        { provide: EventEmitter2, useValue: mockEventEmitter },
        { provide: UtilService, useValue: mockUtilService },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    transferService = moduleRef.get<TransferService>(TransferService);
    walletService = moduleRef.get<WalletService>(WalletService);
    userRepo = moduleRef.get<Repository<User>>(getRepositoryToken(User));
    redisClient = moduleRef.get('REDIS_CLIENT');
  });

  afterAll(async () => {
    if (redisClient) await redisClient.quit();
    const ds = app.get(DataSource);
    await ds.destroy();
    await app.close();
  });

  beforeEach(async () => {
    if (redisClient) await redisClient.flushall();

    await userRepo.save([
      {
        id: 1,
        firstName: 'Alice',
        lastName: 'Wonder',
        email: 'alice@test.com',
        accountNumber: '1234567890',
        pin: '1234',
        password: 'correctpassword',
      },
      {
        id: 2,
        firstName: 'Bob',
        lastName: 'Builder',
        email: 'bob@test.com',
        accountNumber: '0987654321',
        pin: '1234',
        password: 'correctpassword',
      },
    ]);

    const walletRepo = app.get<Repository<Wallet>>(getRepositoryToken(Wallet));
    await walletRepo.save([
      {
        user: { id: 1 } as any,
        balance: 500,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        user: { id: 2 } as any,
        balance: 300,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  });

  describe('initiateTransfer', () => {
    it('should initiate transfer and store OTP in Redis', async () => {
      jest.spyOn(walletService, 'validatePin').mockResolvedValue(true);

      const result = await transferService.initiateTransfer(1, {
        toUserAccountNumber: '0987654321',
        amount: 50,
        pin: '1234',
        description: 'Payment',
      });

      expect(result).toHaveProperty('transferId');

      const data = await redisClient.get(
        `pending-transfer:${result.transferId}`,
      );
      expect(data).toBeTruthy();

      const parsed = JSON.parse(data);
      expect(parsed.amount).toBe(50);
      expect(parsed.toUserAccountNumber).toBe('0987654321');
    });

    it('should throw BadRequestException if pin invalid', async () => {
      jest.spyOn(walletService, 'validatePin').mockResolvedValue(false);

      await expect(
        transferService.initiateTransfer(1, {
          toUserAccountNumber: '0987654321',
          amount: 50,
          pin: '4321',
          description: 'Payment',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if recipient does not exist', async () => {
      jest.spyOn(walletService, 'validatePin').mockResolvedValue(true);

      await expect(
        transferService.initiateTransfer(1, {
          toUserAccountNumber: '963684934',
          amount: 50,
          pin: '1234',
          description: 'Payment',
        }),
      ).rejects.toThrowError('No User with that account number');
    });
  });

  describe('verifyTransfer', () => {
    it('should approve transfer and emit event', async () => {
      jest.spyOn(walletService, 'validatePin').mockResolvedValue(true);

      jest.spyOn(walletService, 'debit').mockResolvedValue({
        id: 1,
        user: { id: 1, firstName: 'Alice', email: 'alice@test.com' } as any,
        balance: 450,
        transaction: [
          {
            id: 10,
            amount: 50,
            status: TransactionStatus.SUCCESS,
            transaction_type: TransactionType.DEBIT,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ] as Transaction[],
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any);

      jest.spyOn(walletService, 'credit').mockResolvedValue({
        id: 2,
        user: { id: 2, firstName: 'Bob', email: 'bob@test.com' } as any,
        balance: 350,
        transaction: [
          {
            id: 11,
            amount: 50,
            status: TransactionStatus.SUCCESS,
            transaction_type: TransactionType.CREDIT,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ] as Transaction[],
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any);

      const transferId = 'test-transfer';

      await redisClient.set(
        `pending-transfer:${transferId}`,
        JSON.stringify({
          fromUser: 1,
          toUserAccountNumber: '0987654321',
          amount: 50,
          otp: '123456',
          description: 'Payment',
        }),
        'EX',
        300,
      );

      const result = await transferService.verifyTransfer({
        transferId,
        otp: '123456',
      });

      expect(result.message).toBe('Transfer approved and processing');
    });

    it('should throw BadRequestException if OTP invalid', async () => {
      const transferId = 'otp-fail';

      await redisClient.set(
        `pending-transfer:${transferId}`,
        JSON.stringify({
          fromUser: 1,
          toUserAccountNumber: '0987654321',
          amount: 50,
          otp: '123456',
        }),
        'EX',
        300,
      );

      await expect(
        transferService.verifyTransfer({ transferId, otp: '000000' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('handle transfer approved event', () => {
    it('should debit and credit wallets and delete Redis key', async () => {
      jest
        .spyOn(walletService, 'debit')
        .mockResolvedValue({ balance: 450 } as any);
      jest
        .spyOn(walletService, 'credit')
        .mockResolvedValue({ balance: 350 } as any);

      await redisClient.set(
        'pending-transfer:evt123',
        JSON.stringify({
          fromUser: 1,
          toUserAccountNumber: '0987654321',
          amount: 50,
        }),
      );

      await transferService.handle('evt123');

      const key = await redisClient.get('pending-transfer:evt123');
      expect(key).toBeNull();
    });
  });
});
