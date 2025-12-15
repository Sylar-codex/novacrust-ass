import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { Repository, DataSource } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from 'src/user/entities/user.entity';
import { OtpCode } from 'src/user/entities/otp.entity';
import { EmailService } from 'src/utility/email/email.service';
import { JwtService } from '@nestjs/jwt';
import { UtilService } from 'src/utility/utilFunc.service';
import * as bcrypt from 'bcrypt';
import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

const mockQueryBuilder = () => {
  const qb: any = {
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    getOne: jest.fn(),
  };
  return qb;
};

const mockRepository = () => ({
  create: jest.fn(),
  save: jest.fn(),
  findOne: jest.fn(),
  find: jest.fn(),
  createQueryBuilder: jest.fn(() => mockQueryBuilder()),
});
describe('AuthService', () => {
  let service: AuthService;
  let userRepository: Repository<User>;
  let otpRepository: Repository<OtpCode>;
  let emailService: EmailService;
  let jwtService: JwtService;
  let utilService: UtilService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: getRepositoryToken(User),
          useFactory: mockRepository,
        },
        {
          provide: getRepositoryToken(OtpCode),
          useFactory: mockRepository,
        },
        {
          provide: DataSource,
          useValue: {
            createQueryRunner: jest.fn().mockReturnValue({
              connect: jest.fn(),
              startTransaction: jest.fn(),
              commitTransaction: jest.fn(),
              rollbackTransaction: jest.fn(),
              release: jest.fn(),
              manager: {
                findOne: jest.fn(),
                save: jest.fn(),
              },
            }),
          },
        },
        {
          provide: EmailService,
          useValue: { sendMail: jest.fn().mockResolvedValue(true) },
        },
        {
          provide: JwtService,
          useValue: { signAsync: jest.fn().mockResolvedValue('token') },
        },
        {
          provide: UtilService,
          useValue: { generateOtp: jest.fn().mockReturnValue('123456') },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    userRepository = module.get(getRepositoryToken(User));
    otpRepository = module.get(getRepositoryToken(OtpCode));
    emailService = module.get(EmailService);
    jwtService = module.get(JwtService);
    utilService = module.get(UtilService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should return a string', () => {
      expect(service.create({} as any)).toBe('This action adds a new auth');
    });
  });

  describe('validatePassword', () => {
    it('should return true if password matches', async () => {
      jest.spyOn(bcrypt, 'compare').mockResolvedValue(true);
      const result = await service.validatePassword('hashed', 'plain');
      expect(result).toBe(true);
    });

    it('should return false if password does not match', async () => {
      jest.spyOn(bcrypt, 'compare').mockResolvedValue(false);
      const result = await service.validatePassword('hashed', 'plain');
      expect(result).toBe(false);
    });
  });

  describe('two_factor_auth', () => {
    it('should call OTP generation and sendMail', async () => {
      const user = {
        id: 1,
        firstName: 'John',
        email: 'john@example.com',
      } as any;
      const spyOtp = jest.spyOn(utilService, 'generateOtp');
      const spyEmail = jest.spyOn(emailService, 'sendMail');

      const result = await service.two_factor_auth(user);
      expect(spyOtp).toHaveBeenCalled();
      expect(spyEmail).toHaveBeenCalled();
      expect(result).toEqual({ message: '2 Factor verification email sent' });
    });
  });

  describe('login', () => {
    it('should throw UnauthorizedException if user not found', async () => {
      const mockQB = userRepository.createQueryBuilder();
      (mockQB.getOne as jest.Mock).mockResolvedValueOnce(null); // cast to jest.Mock
      await expect(
        service.login({ email: 'a@b.com', password: 'pass' } as any),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if email not verified', async () => {
      const user = { emailVerified: false } as any;
      const mockQB = userRepository.createQueryBuilder();
      (mockQB.getOne as jest.Mock).mockResolvedValueOnce(user);
      await expect(
        service.login({ email: 'a@b.com', password: 'pass' } as any),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
