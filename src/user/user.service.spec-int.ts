import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserService } from './user.service';
import { WalletService } from 'src/wallet/wallet.service';
import { EmailService } from 'src/utility/email/email.service';
import { UtilService } from 'src/utility/utilFunc.service';
import { JwtService } from '@nestjs/jwt';
import { User } from './entities/user.entity';
import { Wallet } from 'src/wallet/entities/wallet.entity';
import { OtpCode } from './entities/otp.entity';
import { Transaction } from 'src/wallet/entities/transaction.entity';
import * as bcrypt from 'bcrypt';

describe('UserService Integration', () => {
  let userService: UserService;
  let emailService: EmailService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: ':memory:',
          dropSchema: true,
          entities: [User, Wallet, Transaction, OtpCode],
          synchronize: true,
          extra: { supportBigInt: true },
        }),
        TypeOrmModule.forFeature([User, Wallet, Transaction, OtpCode]),
      ],
      providers: [
        UserService,
        WalletService,
        UtilService,
        JwtService,
        {
          provide: EmailService,
          useValue: {
            sendMail: jest.fn().mockResolvedValue(true),
          },
        },
      ],
    }).compile();

    userService = module.get<UserService>(UserService);
    emailService = module.get<EmailService>(EmailService);
  });

  afterEach(async () => {
    // Close the module to release DB connections
    await (await userService['userRepository'].manager.connection).close();
  });

  it('should create user, wallet, OTP, and send email', async () => {
    const spyEmail = jest.spyOn(emailService, 'sendMail');

    const hashedPin = await bcrypt.hash('1234', 10);

    const result = await userService.createAccount({
      fullName: 'Alice Wonder',
      email: 'alice@test.com',
      password: 'pass',
      pin: hashedPin,
    });

    expect(result.message).toContain('Account created successfully');
    expect(result.data.email).toBe('alice@test.com');
    expect(spyEmail).toHaveBeenCalled();

    // You can also query DB to assert wallet & OTP creation
    const wallet = await userService['walletService'][
      'walletRepository'
    ].findOne({
      where: { user: { email: 'alice@test.com' } },
      relations: ['user'],
    });
    expect(wallet).toBeDefined();
    expect(wallet.balance).toBe(0);
  });
});
