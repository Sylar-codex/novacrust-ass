import { Test, TestingModule } from '@nestjs/testing';
import { UserService } from './user.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { OtpCode } from './entities/otp.entity';
import { WalletService } from 'src/wallet/wallet.service';
import { EmailService } from 'src/utility/email/email.service';
import { UtilService } from 'src/utility/utilFunc.service';
import { ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

describe('UserService', () => {
  let service: UserService;
  let userRepo;
  let otpRepo;
  let util;
  let emailService;
  let walletService;

  const mockUserRepository = () => ({
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  });

  const mockOtpRepository = () => ({
    create: jest.fn(),
    save: jest.fn(),
  });

  const mockWalletService = () => ({
    create: jest.fn(),
  });

  const mockEmailService = () => ({
    sendMail: jest.fn(),
  });

  const mockUtilService = () => ({
    generateOtp: jest.fn(),
    random10Digit: jest.fn(),
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,

        { provide: getRepositoryToken(User), useValue: mockUserRepository() },
        { provide: getRepositoryToken(OtpCode), useValue: mockOtpRepository() },

        { provide: UtilService, useValue: mockUtilService() },
        { provide: EmailService, useValue: mockEmailService() },
        { provide: WalletService, useValue: mockWalletService() },
        { provide: JwtService, useValue: { sign: jest.fn() } },
      ],
    }).compile();

    service = module.get<UserService>(UserService);

    userRepo = module.get(getRepositoryToken(User));
    otpRepo = module.get(getRepositoryToken(OtpCode));
    util = module.get(UtilService);
    emailService = module.get(EmailService);
    walletService = module.get(WalletService);
  });

  const mockDto = {
    fullName: 'John Doe',
    email: 'john@example.com',
    password: 'password',
    pin: '1234',
  };

  it('should throw ConflictException if user already exists', async () => {
    userRepo.findOne.mockResolvedValue({ id: 1 });

    await expect(service.createAccount(mockDto)).rejects.toThrow(
      ConflictException,
    );
  });

  it('should create a new user successfully', async () => {
    userRepo.findOne.mockResolvedValue(null);
    util.random10Digit.mockReturnValue('1234567890');
    util.generateOtp.mockReturnValue('999999');

    userRepo.create.mockReturnValue({
      ...mockDto,
      firstName: 'John',
      lastName: 'Doe',
      accountNumber: undefined,
    });

    userRepo.save.mockResolvedValue({
      id: 10,
      email: mockDto.email,
      firstName: 'John',
      lastName: 'Doe',
      accountNumber: '1234567890',
    });

    otpRepo.create.mockReturnValue({ otpCode: '999999' });

    emailService.sendMail.mockResolvedValue(true);

    walletService.create.mockResolvedValue(true);

    const result = await service.createAccount(mockDto);

    expect(userRepo.save).toHaveBeenCalled();
    expect(otpRepo.save).toHaveBeenCalled();
    expect(emailService.sendMail).toHaveBeenCalled();
    expect(walletService.create).toHaveBeenCalledWith({ user_id: 10 });

    expect(result.message).toBe(
      'Account created successfully, please verify your email.',
    );
    expect(result.data.email).toBe(mockDto.email);
  });

  it('should return user profile', async () => {
    const mockUser = {
      id: 1,
      firstName: 'John',
      lastName: 'Doe',
      wallet: {},
      transaction: [],
    };

    userRepo.findOne.mockResolvedValue(mockUser);

    const result = await service.getUserProfile(1);

    expect(result.data).toEqual(mockUser);
    expect(userRepo.findOne).toHaveBeenCalledWith({
      where: { id: 1 },
      relations: ['wallet', 'transaction'],
    });
  });
});
