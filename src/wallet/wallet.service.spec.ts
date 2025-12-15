import { Test, TestingModule } from '@nestjs/testing';
import { WalletService } from './wallet.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Wallet } from './entities/wallet.entity';
import { User } from 'src/user/entities/user.entity';
import { Transaction } from './entities/transaction.entity';
import { EmailService } from 'src/utility/email/email.service';
import { DataSource, EntityManager } from 'typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  TransactionStatus,
  TransactionType,
  ApplicationEvent,
} from 'src/utility/enums/enum';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UtilService } from 'src/utility/utilFunc.service';

const mockRepo = () => ({
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  find: jest.fn(),
  createQueryBuilder: jest.fn(() => ({
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getOne: jest.fn(),
  })),
});

describe('WalletService - Full Unit Tests', () => {
  let service: WalletService;
  let walletRepository;
  let userRepository;
  let transactionRepository;
  let emailService;
  let dataSource: DataSource;
  let utilService: UtilService;
  let eventEmitter: EventEmitter2;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WalletService,
        { provide: getRepositoryToken(Wallet), useFactory: mockRepo },
        { provide: getRepositoryToken(User), useFactory: mockRepo },
        { provide: getRepositoryToken(Transaction), useFactory: mockRepo },
        {
          provide: EmailService,
          useValue: { sendMail: jest.fn().mockResolvedValue(true) },
        },
        {
          provide: DataSource,
          useValue: {
            transaction: jest.fn((cb) => cb({ getRepository: mockRepo })),
          },
        },
        {
          provide: UtilService,
          useValue: { generateReferenceId: jest.fn(() => 'ref123') },
        },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = module.get<WalletService>(WalletService);
    walletRepository = module.get(getRepositoryToken(Wallet));
    userRepository = module.get(getRepositoryToken(User));
    transactionRepository = module.get(getRepositoryToken(Transaction));
    emailService = module.get(EmailService);
    dataSource = module.get(DataSource);
    utilService = module.get(UtilService);
    eventEmitter = module.get(EventEmitter2);
  });

  describe('create', () => {
    it('creates wallet successfully', async () => {
      const user = { id: 1 };
      userRepository.findOne.mockResolvedValue(user);
      walletRepository.create.mockReturnValue({ user });
      walletRepository.save.mockResolvedValue({ id: 2, user });

      const res = await service.create({ user_id: 1 });
      expect(res.data.id).toBe(2);
    });

    it('throws if user not found', async () => {
      userRepository.findOne.mockResolvedValue(null);
      await expect(service.create({ user_id: 1 })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('fundWallet', () => {
    it('funds wallet and records transaction', async () => {
      const user = { id: 1, email: 't@t.com' };
      const wallet = { balance: 100 };

      userRepository.findOne.mockResolvedValue(user);
      walletRepository.findOne.mockResolvedValue(wallet);
      walletRepository.save.mockResolvedValue({ balance: 200 });

      transactionRepository.create.mockReturnValue({});
      transactionRepository.save.mockResolvedValue({});

      const res = await service.fundWallet(1, { amount: 100 });
      expect(res.data.balance).toBe(200);
    });

    it('throws if wallet not found', async () => {
      userRepository.findOne.mockResolvedValue({ id: 1 });
      walletRepository.findOne.mockResolvedValue(null);
      await expect(service.fundWallet(1, { amount: 50 })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findAllWallet', () => {
    it('returns all wallets', async () => {
      const data = [{ id: 1 }];
      walletRepository.find.mockResolvedValue(data);
      const res = await service.findAllWallet();
      expect(res.data).toHaveLength(1);
    });
  });

  describe('findUserWallet', () => {
    it('returns wallet when pin valid', async () => {
      const user = { id: 1, pin: 'hashed' };
      const wallet = { balance: 100 };

      const qb = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(user),
      };
      jest.spyOn(userRepository, 'createQueryBuilder').mockReturnValue(qb);
      jest.spyOn(service, 'validatePin').mockResolvedValue(true);
      walletRepository.findOne.mockResolvedValue(wallet);

      const res = await service.findUserWallet(1, '1234');
      expect(res.data.balance).toBe(100);
    });

    it('throws if pin invalid', async () => {
      const user = { id: 1, pin: 'hash' };
      const qb = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(user),
      };
      jest.spyOn(userRepository, 'createQueryBuilder').mockReturnValue(qb);
      jest.spyOn(service, 'validatePin').mockResolvedValue(false);

      await expect(service.findUserWallet(1, 'wrong')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('withdrawFromWallet', () => {
    it('withdraws successfully', async () => {
      const user = { id: 1, pin: 'hashed' };
      const qb = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(user),
      };
      jest.spyOn(userRepository, 'createQueryBuilder').mockReturnValue(qb);
      jest.spyOn(service, 'validatePin').mockResolvedValue(true);

      const mockTransaction: Transaction = {
        amount: 100,
        status: TransactionStatus.SUCCESS,
        transaction_type: TransactionType.WITHDRAWAL,
        referenceId: 'ref123',
        wallet: {} as Wallet,
        user: {} as User,
        description: 'Test transaction',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      jest
        .spyOn(service, 'debit')
        .mockImplementation(async (_userId, _details, _manager) => ({
          alreadyProcessed: false,
          wallet: {
            id: 1,
            balance: 1000,
            transaction: [mockTransaction],
            createdAt: new Date(),
            updatedAt: new Date(),
            user: {} as User,
            currency: 'USD',
          } as unknown as Wallet,
          user: {} as User,
        }));

      const res = await service.withdrawFromWallet(1, '1234', { amount: 50 });
      expect(res.message).toBe('Withdrawn from wallet successfully');
    });
  });

  describe('debit', () => {
    it('throws if wallet not found', async () => {
      userRepository.findOne.mockResolvedValue({ id: 1 });
      walletRepository.findOne.mockResolvedValue(null);
      await expect(
        service.debit(
          1,
          { amount: 100, referenceId: 'ref' },
          {} as EntityManager,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws if insufficient funds', async () => {
      userRepository.findOne.mockResolvedValue({ id: 1 });
      walletRepository.findOne.mockResolvedValue({ balance: 50 });
      await expect(
        service.debit(
          1,
          { amount: 100, referenceId: 'ref' },
          {} as EntityManager,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('processes debit transaction and emits event', async () => {
      const user = { id: 1, email: 't@t.com', firstName: 'Test' };
      const wallet = { balance: 200, user };
      userRepository.findOne.mockResolvedValue(user);
      walletRepository.findOne.mockResolvedValue(wallet);
      walletRepository.save.mockResolvedValue({ ...wallet, balance: 100 });
      transactionRepository.create.mockReturnValue({});
      transactionRepository.save.mockResolvedValue({});

      const res = await service.debit(
        1,
        { amount: 100, referenceId: 'ref' },
        {} as EntityManager,
      );
      expect(res.wallet.balance).toBe(100);
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        ApplicationEvent.DEBIT_ALERT_NOTIFICATION,
        expect.any(Object),
      );
    });
  });

  describe('credit', () => {
    it('throws if user not found', async () => {
      userRepository.findOne.mockResolvedValue(null);
      await expect(
        service.credit(
          'ACC',
          { amount: 100, referenceId: 'ref' },
          {} as EntityManager,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws if wallet not found', async () => {
      userRepository.findOne.mockResolvedValue({ accountNumber: 'ACC' });
      walletRepository.findOne.mockResolvedValue(null);
      await expect(
        service.credit(
          'ACC',
          { amount: 100, referenceId: 'ref' },
          {} as EntityManager,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('processes credit transaction and emits event', async () => {
      const user = {
        id: 1,
        email: 't@t.com',
        firstName: 'Test',
        accountNumber: 'ACC',
      };
      const wallet = { balance: 100, user };
      userRepository.findOne.mockResolvedValue(user);
      walletRepository.findOne.mockResolvedValue(wallet);
      walletRepository.save.mockResolvedValue({ ...wallet, balance: 200 });
      transactionRepository.create.mockReturnValue({});
      transactionRepository.save.mockResolvedValue({});

      const res = await service.credit(
        'ACC',
        { amount: 100, referenceId: 'ref' },
        {} as EntityManager,
      );
      expect(res.wallet.balance).toBe(200);
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        ApplicationEvent.CREDIT_ALERT_NOTIFICATION,
        expect.any(Object),
      );
    });
  });

  describe('reverseTransaction', () => {
    it('reverses a transaction', async () => {
      const mockTx = {
        referenceId: 'ref',
        amount: 100,
        transaction_type: TransactionType.DEBIT,
        wallet: {} as Wallet,
        user: {} as User,
      };
      transactionRepository.findOne.mockResolvedValue(mockTx);
      transactionRepository.create.mockReturnValue(mockTx);
      transactionRepository.save.mockResolvedValue(mockTx);

      const res = await service.reverseTransaction('ref', {
        getRepository: () => transactionRepository,
      } as unknown as EntityManager);
      expect(res.status).toBeUndefined(); // since we mock save without status
    });

    it('throws if transaction not found', async () => {
      transactionRepository.findOne.mockResolvedValue(null);
      await expect(
        service.reverseTransaction('ref', {
          getRepository: () => transactionRepository,
        } as unknown as EntityManager),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getUserTransactionHistory', () => {
    it('returns transactions', async () => {
      const transactions = [{ id: 1 }];

      transactionRepository.find.mockResolvedValue(transactions);

      const res = await service.getUserTransactionHistory(1, {
        page: '1',
        limit: '10',
      });

      expect(transactionRepository.find).toHaveBeenCalledWith({
        where: { user: { id: 1 } },
        skip: 0,
        take: 10,
      });

      expect(res.data).toHaveLength(1);
    });

    it('returns message if no transactions', async () => {
      transactionRepository.find.mockResolvedValue([]);

      const res = await service.getUserTransactionHistory(1, {
        page: '1',
        limit: '10',
      });

      expect(res.message).toBe('No transaction yet for this user');
    });
  });

  describe('getTransactionByReferenceId', () => {
    it('returns transaction if exists', async () => {
      transactionRepository.find.mockResolvedValue([{ referenceId: 'ref' }]);
      const res = await service.getTransactionByReferenceId('ref');
      expect(res).toHaveLength(1);
    });

    it('returns message if not exists', async () => {
      transactionRepository.find.mockResolvedValue([]);
      const res = await service.getTransactionByReferenceId('ref');
      expect(res.message).toContain('No transaction');
    });
  });

  describe('validatePin', () => {
    it('returns true if pin matches', async () => {
      jest.spyOn(bcrypt, 'compare').mockResolvedValue(true);
      expect(await service.validatePin('hash', 'plain')).toBe(true);
    });

    it('returns false if pin mismatches', async () => {
      jest.spyOn(bcrypt, 'compare').mockResolvedValue(false);
      expect(await service.validatePin('hash', 'plain')).toBe(false);
    });
  });
});
