import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateWalletDto } from './dto/create-wallet.dto';
import { UpdateWalletDto } from './dto/update-wallet.dto';
import { EmailOptions, IResponse } from 'src/interface/interface';
import { InjectRepository } from '@nestjs/typeorm';
import { Wallet } from './entities/wallet.entity';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { User } from 'src/user/entities/user.entity';
import { WalletTransaction } from './dto/fund-wallet.sto';
import { Transaction } from './entities/transaction.entity';
import {
  ApplicationEvent,
  EmailTemplates,
  TransactionStatus,
  TransactionType,
} from 'src/utility/enums/enum';
import * as bcrypt from 'bcrypt';
import { EmailService } from 'src/utility/email/email.service';
import { UtilService } from 'src/utility/utilFunc.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TransactionQueryParam } from './dto/transaction-query-param.dto';

@Injectable()
export class WalletService {
  constructor(
    private readonly dataSource: DataSource,

    @InjectRepository(Wallet)
    private walletRepository: Repository<Wallet>,

    @InjectRepository(User)
    private userRepository: Repository<User>,

    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,

    private readonly emailService: EmailService,

    private utilService: UtilService,
    private eventEmitter: EventEmitter2,
  ) {}
  async create(createWalletDto: CreateWalletDto): Promise<IResponse> {
    const { user_id } = createWalletDto;

    const user = await this.userRepository.findOne({ where: { id: user_id } });
    if (!user) throw new NotFoundException('User not found');
    const wallet = this.walletRepository.create({ user });

    const savedWallet = await this.walletRepository.save(wallet);
    return { message: 'Wallet createed', data: savedWallet };
  }

  async fundWallet(
    user_id: number,
    payload: WalletTransaction,
  ): Promise<IResponse> {
    const user = await this.userRepository.findOne({ where: { id: user_id } });
    if (!user) throw new NotFoundException('User not found');

    const wallet = await this.walletRepository.findOne({
      where: { user: { id: user_id } },
    });
    if (!wallet) throw new NotFoundException('Wallet for user not found');

    const current = Number(wallet.balance);
    const amount = Number(payload.amount);

    const newBalance = current + amount;
    wallet.balance = newBalance;
    const savedWallet = await this.walletRepository.save(wallet);

    const referenceId = this.utilService.generateReferenceId();

    const data: Transaction = {
      amount: amount,
      transaction_type: TransactionType.FUNDING,
      status: TransactionStatus.SUCCESS,
      wallet: savedWallet,
      user: user,
      referenceId,
    };

    const transaction = this.transactionRepository.create(data);
    await this.transactionRepository.save(transaction);
    return { message: 'successfully funded wallet', data: savedWallet };
  }

  async findAllWallet(): Promise<IResponse> {
    const wallets = await this.walletRepository.find();
    return { message: 'retrieved wallet successfully', data: wallets };
  }

  async findUserWallet(user_id: number, pin: string): Promise<IResponse> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.pin')
      .where('user.id = :id', { id: user_id })
      .getOne();
    if (!user) throw new NotFoundException('User not found');

    if (!(await this.validatePin(user.pin, pin))) {
      throw new BadRequestException('Wrong Pin');
    }

    const wallet = await this.walletRepository.findOne({
      where: { user: { id: user_id } },
    });

    if (!wallet) throw new NotFoundException('Wallet for user not found');

    return { message: 'Retrieved wallet successfully', data: wallet };
  }

  async withdrawFromWallet(
    user_id: number,
    pin: string,
    payload: WalletTransaction,
  ): Promise<IResponse> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.pin')
      .where('user.id = :id', { id: user_id })
      .getOne();

    if (!user) throw new NotFoundException('User not found');

    const pinIsValid = await this.validatePin(user.pin, pin);
    if (!pinIsValid) {
      throw new BadRequestException('Wrong Pin');
    }

    await this.dataSource.transaction(async (manager) => {
      await this.debit(
        user_id,
        {
          amount: payload.amount,
          description: 'Wallet withdrawal',
          referenceId: this.utilService.generateReferenceId(),
          transaction_type: TransactionType.WITHDRAWAL,
        },
        manager,
      );
    });

    return { message: 'Withdrawn from wallet successfully' };
  }

  async debit(
    user_id: number,
    {
      description,
      amount,
      referenceId,
      transaction_type,
    }: {
      description?: string;
      amount: number;
      referenceId: string;
      transaction_type?: TransactionType;
    },
    manager: EntityManager,
  ) {
    const userRepo = manager
      ? manager.getRepository(User)
      : this.userRepository;

    const walletRepo = manager
      ? manager.getRepository(Wallet)
      : this.walletRepository;

    const transactionRepo = manager
      ? manager.getRepository(Transaction)
      : this.transactionRepository;

    const existingTx = await transactionRepo.findOne({
      where: { referenceId, transaction_type: TransactionType.DEBIT },
    });

    if (existingTx) {
      return {
        alreadyProcessed: true,
        wallet: existingTx.wallet,
        user: existingTx.user,
      };
    }

    const user = await userRepo.findOne({ where: { id: user_id } });
    if (!user) throw new NotFoundException('User not found');

    const wallet = await walletRepo.findOne({
      where: { user: { id: user_id } },
      relations: ['user'],
      lock: manager ? { mode: 'pessimistic_write' } : undefined,
    });

    if (!wallet) throw new BadRequestException('Wallet not found');

    const current = Number(wallet.balance);
    const final_amount = Number(amount);

    if (current < final_amount)
      throw new BadRequestException('Insufficient balance');

    const newBalance = current - final_amount;
    wallet.balance = newBalance;
    const savedWallet = await walletRepo.save(wallet);

    const data: Transaction = {
      amount: final_amount,
      transaction_type: transaction_type ?? TransactionType.DEBIT,
      status: TransactionStatus.SUCCESS,
      wallet: savedWallet,
      user,
      description,
      referenceId,
    };

    const transaction = transactionRepo.create(data);
    await transactionRepo.save(transaction);

    this.eventEmitter.emit(ApplicationEvent.DEBIT_ALERT_NOTIFICATION, {
      user,
      final_amount,
      wallet: savedWallet,
    });
    return { alreadyProcessed: false, wallet: savedWallet, user };
  }

  async credit(
    accountNumber: string,
    {
      description,
      amount,
      referenceId,
    }: { description?: string; amount: number; referenceId: string },
    manager: EntityManager,
  ) {
    const userRepo = manager
      ? manager.getRepository(User)
      : this.userRepository;

    const walletRepo = manager
      ? manager.getRepository(Wallet)
      : this.walletRepository;

    const transactionRepo = manager
      ? manager.getRepository(Transaction)
      : this.transactionRepository;

    const existingTx = await transactionRepo.findOne({
      where: { referenceId, transaction_type: TransactionType.CREDIT },
    });

    if (existingTx) {
      return {
        alreadyProcessed: true,
        wallet: existingTx.wallet,
        user: existingTx.user,
      };
    }

    const user = await userRepo.findOne({
      where: { accountNumber },
    });
    if (!user) throw new NotFoundException('User not found');
    const wallet = await walletRepo.findOne({
      where: { user: { accountNumber: accountNumber } },
    });
    if (!wallet) throw new BadRequestException('Wallet not found');

    const current = Number(wallet.balance);
    const final_amount = Number(amount);

    const newBalance = current + final_amount;
    wallet.balance = newBalance;
    const savedWallet = await walletRepo.save(wallet);

    const data: Transaction = {
      amount: final_amount,
      transaction_type: TransactionType.CREDIT,
      status: TransactionStatus.SUCCESS,
      wallet: savedWallet,
      user,
      description,
      referenceId,
    };

    const transaction = transactionRepo.create(data);
    await transactionRepo.save(transaction);

    this.eventEmitter.emit(ApplicationEvent.CREDIT_ALERT_NOTIFICATION, {
      user,
      final_amount,
      wallet: savedWallet,
    });

    return { alreadyProcessed: false, wallet: savedWallet, user };
  }

  async reverseTransaction(referenceId: string, manager: EntityManager) {
    const transactionRepo = manager.getRepository(Transaction);

    const transaction = await transactionRepo.findOne({
      where: { referenceId },
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found for reversal');
    }

    const reversedTransaction = transactionRepo.create({
      amount: transaction.amount,
      transaction_type:
        transaction.transaction_type === TransactionType.DEBIT
          ? TransactionType.CREDIT
          : TransactionType.DEBIT,
      status: TransactionStatus.REVERSED,
      wallet: transaction.wallet,
      user: transaction.user,
      referenceId,
    });

    await transactionRepo.save(reversedTransaction);

    return reversedTransaction;
  }

  async getUserTransactionHistory(
    user_id: number,
    options: TransactionQueryParam,
  ): Promise<IResponse> {
    const page = Number(options.page) || 1;
    const limit = Number(options.limit) || 10;
    const skip = (page - 1) * limit;

    const transactions = await this.transactionRepository.find({
      where: { user: { id: user_id } },
      skip,
      take: limit,
    });
    if (!transactions.length) {
      return { message: 'No transaction yet for this user' };
    }

    return {
      message: 'Transaction hitory retrieved successfully',
      data: transactions,
    };
  }

  async getTransactionByReferenceId(referenceId: string) {
    const transaction = await this.transactionRepository.find({
      where: { referenceId },
    });

    if (transaction.length < 1) {
      return { message: `No transaction with reference id ${referenceId}` };
    }

    return { message: 'successfully retrieved', data: transaction };
  }

  async validatePin(hashedPin: string, plainPin: string) {
    const isValidPin = await bcrypt.compare(plainPin, hashedPin);
    if (isValidPin) {
      return true;
    }
    return false;
  }
}
