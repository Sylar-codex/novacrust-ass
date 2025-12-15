import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from 'src/user/entities/user.entity';
import { OtpCode } from 'src/user/entities/otp.entity';
import { EmailService } from 'src/utility/email/email.service';
import { JwtService } from '@nestjs/jwt';
import { UtilService } from 'src/utility/utilFunc.service';
import * as bcrypt from 'bcrypt';
import { UnauthorizedException, BadRequestException } from '@nestjs/common';
import { Wallet } from 'src/wallet/entities/wallet.entity';
import { Transaction } from 'src/wallet/entities/transaction.entity';

jest.setTimeout(30000);

class MockEmailService {
  sendMail = jest.fn().mockResolvedValue(true);
}

class MockJwtService {
  signAsync = jest.fn().mockResolvedValue('mocked-jwt-token');
}

let userRepo;
let walletRepo;
let otpRepo;

describe('AuthService (Integration)', () => {
  let service: AuthService;

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: ':memory:',
          entities: [User, OtpCode, Wallet, Transaction],
          synchronize: true,
          dropSchema: true,
          extra: { supportBigInt: true },
        }),
        TypeOrmModule.forFeature([User, OtpCode, Wallet, Transaction]),
      ],
      providers: [
        AuthService,
        UtilService,
        {
          provide: EmailService,
          useValue: { sendMail: jest.fn().mockResolvedValue(true) },
        },
        {
          provide: JwtService,
          useValue: { signAsync: jest.fn().mockResolvedValue('fake-jwt') },
        },
        {
          provide: UtilService,
          useValue: { generateOtp: jest.fn().mockReturnValue('123456') },
        },
      ],
    }).compile();

    service = moduleRef.get<AuthService>(AuthService);

    userRepo = moduleRef.get('UserRepository');
    walletRepo = moduleRef.get('WalletRepository');
    otpRepo = moduleRef.get('OtpCodeRepository');
  });

  //   afterAll(async () => {
  //     // safely close database connections
  //     const dataSource = service['dataSource'];
  //     if (dataSource && dataSource.isInitialized) {
  //       await dataSource.destroy();
  //     }
  //   });

  afterAll(async () => {
    if (service && service['dataSource']?.isInitialized) {
      await service['dataSource'].destroy();
    }
  });

  describe('login', () => {
    it('should throw UnauthorizedException if user not found', async () => {
      await expect(
        service.login({ email: 'nonexistent@example.com', password: '1234' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if email not verified', async () => {
      const wallet = walletRepo.create({ balance: 0 });
      await walletRepo.save(wallet);
      const password = await bcrypt.hash('correctpassword', 10);
      const userRepo = service['userRepository'];
      const user = userRepo.create({
        email: 'test@example.com',
        password,
        firstName: 'Test',
        lastName: 'User',
        emailVerified: false,
        pin: '1234',
        accountNumber: '1234567890',
        wallet: wallet,
      });
      await userRepo.save(user);

      await expect(
        service.login({ email: 'test@example.com', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if password invalid', async () => {
      const wallet = walletRepo.create({ balance: 0 });
      await walletRepo.save(wallet);
      const password = await bcrypt.hash('correctpassword', 10);
      const userRepo = service['userRepository'];
      const user = userRepo.create({
        email: 'verified@example.com',
        password,
        firstName: 'Verified',
        lastName: 'User',
        emailVerified: true,
        pin: '1234',
        accountNumber: '0987654321',
        wallet: wallet,
      });
      await userRepo.save(user);

      await expect(
        service.login({ email: 'verified@example.com', password: 'wrongpass' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should send 2FA email and return message if login successful', async () => {
      const wallet = await walletRepo.save(walletRepo.create({ balance: 0 }));

      const password = await bcrypt.hash('correctpassword', 10);

      await service['userRepository']
        .createQueryBuilder()
        .insert()
        .into(User)
        .values({
          email: 'verified2@example.com',
          password,
          firstName: 'Verified2',
          lastName: 'User2',
          emailVerified: true,
          pin: '1234',
          accountNumber: '1234987650',
          wallet: wallet,
        })
        .execute();

      const result = await service.login({
        email: 'verified2@example.com',
        password: 'correctpassword',
      });

      expect(result).toEqual({
        message: 'You have just received an email to confirm your login',
      });

      expect(service['emailService'].sendMail).toHaveBeenCalled();
    });
  });

  describe('verifyEmail', () => {
    it('should throw BadRequestException if OTP invalid', async () => {
      await expect(
        service.verifyEmail({ email: 'fake@example.com', otpCode: '0000' }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
