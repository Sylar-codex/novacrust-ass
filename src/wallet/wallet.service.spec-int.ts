import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, BadRequestException } from '@nestjs/common';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';

import { WalletService } from './wallet.service';
import { Wallet } from './entities/wallet.entity';
import { User } from 'src/user/entities/user.entity';
import { Transaction } from './entities/transaction.entity';
import { OtpCode } from 'src/user/entities/otp.entity';
import { EmailService } from 'src/utility/email/email.service';
import { TransactionType, TransactionStatus } from 'src/utility/enums/enum';

class MockEmailService {
  sendMail = jest.fn().mockResolvedValue(true);
}

describe('WalletService (Integration)', () => {
  let app: INestApplication;
  let walletService: WalletService;
  let userRepo: Repository<User>;
  let walletRepo: Repository<Wallet>;
  let transactionRepo: Repository<Transaction>;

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
        { provide: EmailService, useClass: MockEmailService },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    walletService = moduleRef.get(WalletService);
    userRepo = moduleRef.get(getRepositoryToken(User));
    walletRepo = moduleRef.get(getRepositoryToken(Wallet));
    transactionRepo = moduleRef.get(getRepositoryToken(Transaction));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await transactionRepo.clear();
    await walletRepo.clear();
    await userRepo.clear();

    const hashedPin = await bcrypt.hash('1234', 10);

    const user1 = await userRepo.save({
      id: 1,
      firstName: 'Alice',
      lastName: 'Wonder',
      email: 'alice@test.com',
      password: 'pass',
      pin: hashedPin,
      accountNumber: '1000000001',
    });

    const user2 = await userRepo.save({
      id: 2,
      firstName: 'Bob',
      lastName: 'Builder',
      email: 'bob@test.com',
      password: 'pass',
      pin: hashedPin,
      accountNumber: '1000000002',
    });

    await walletRepo.save([
      { balance: 500, user: user1, currency: 'USD' },
      { balance: 300, user: user2, currency: 'USD' },
    ]);
  });

  describe('findUserWallet', () => {
    it('should retrieve wallet if pin is valid', async () => {
      const result = await walletService.findUserWallet(1, '1234');
      expect(result.data.balance).toBe(500);
    });

    it('should throw BadRequestException for invalid pin', async () => {
      await expect(walletService.findUserWallet(1, 'wrong')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('fundWallet', () => {
    it('should increase wallet balance and create a transaction', async () => {
      const res = await walletService.fundWallet(1, { amount: 200 });

      expect(res.data.balance).toBe(700);

      const tx = await transactionRepo.find({ where: { user: { id: 1 } } });
      expect(tx.length).toBe(1);
      expect(tx[0].amount).toBe(200);
      expect(tx[0].transaction_type).toBe(TransactionType.FUNDING);
      expect(tx[0].status).toBe(TransactionStatus.SUCCESS);
    });
  });

  describe('withdrawFromWallet', () => {
    it('should withdraw successfully and create DEBIT transaction', async () => {
      const res = await walletService.withdrawFromWallet(1, '1234', {
        amount: 100,
      });

      expect(res.message).toBe('Withdrawn from wallet successfully');

      const wallet = await walletRepo.findOne({ where: { user: { id: 1 } } });
      expect(wallet.balance).toBe(400);

      const tx = await transactionRepo.find({ where: { user: { id: 1 } } });
      expect(tx[0].transaction_type).toBe(TransactionType.WITHDRAWAL);
      expect(tx[0].amount).toBe(100);
      expect(tx[0].status).toBe(TransactionStatus.SUCCESS);
    });
  });

  describe('debit', () => {
    it('should subtract balance and create DEBIT transaction', async () => {
      const wallet = await walletService.debit(
        1,
        {
          amount: 200,
          description: 'x transaction',
          referenceId: 'test-ref-1',
          transaction_type: TransactionType.DEBIT,
        },
        undefined,
      );

      expect(wallet.wallet.balance).toBe(300);

      const tx = await transactionRepo.findOne({
        where: { referenceId: 'ref1' },
      });
      expect(tx.amount).toBe(200);
      expect(tx.transaction_type).toBe(TransactionType.DEBIT);
    });

    it('should throw if insufficient balance', async () => {
      await expect(
        walletService.debit(
          1,
          {
            amount: 600,
            description: 'x transaction',
            referenceId: 'ref2',
            transaction_type: TransactionType.DEBIT,
          },
          undefined,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('credit', () => {
    it('should add money and create CREDIT transaction', async () => {
      const res = await walletService.credit(
        '1000000001',
        {
          amount: 150,
          description: 'x transaction',
          referenceId: 'test-ref-2',
        },
        undefined,
      );

      expect(res.wallet.balance).toBe(650);

      const tx = await transactionRepo.findOne({
        where: { referenceId: 'ref3' },
      });
      expect(tx.transaction_type).toBe(TransactionType.CREDIT);
      expect(tx.amount).toBe(150);
    });
  });

  describe('getUserTransactionHistory (integration)', () => {
    it('should return empty message if no transactions', async () => {
      const res = await walletService.getUserTransactionHistory(1, {
        page: '1',
        limit: '10',
      });

      expect(res.message).toBe('No transaction yet for this user');
    });

    it('should return transactions after credit', async () => {
      await walletService.credit(
        '1000000001',
        {
          amount: 100,
          description: 'x transaction',
          referenceId: 'ref4',
        },
        undefined,
      );

      const res = await walletService.getUserTransactionHistory(1, {
        page: '1',
        limit: '10',
      });

      expect(res.data.length).toBe(1);
      expect(res.data[0].amount).toBe(100);
      expect(res.data[0].transaction_type).toBe(TransactionType.CREDIT);
    });
  });
});
