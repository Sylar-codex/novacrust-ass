import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { LoginDto } from './dto/login.dto';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: AuthService;

  const mockAuthService = {
    verifyEmail: jest.fn(),
    login: jest.fn(),
  };

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: mockAuthService }],
    }).compile();

    controller = moduleRef.get<AuthController>(AuthController);
    authService = moduleRef.get<AuthService>(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('verifyEmail', () => {
    it('should call authService.verifyEmail and return result', async () => {
      const dto: VerifyEmailDto = {
        email: 'test@example.com',
        otpCode: '1234',
      };
      const result = { message: 'Email verified', data: {} };
      mockAuthService.verifyEmail.mockResolvedValue(result);

      const response = await controller.verifyEmail(dto);

      expect(authService.verifyEmail).toHaveBeenCalledWith(dto);
      expect(response).toBe(result);
    });
  });

  describe('login', () => {
    it('should call authService.login and return result', async () => {
      const dto: LoginDto = {
        email: 'test@example.com',
        password: 'password123',
      };
      const result = { message: '2FA email sent' };
      mockAuthService.login.mockResolvedValue(result);

      const response = await controller.login(dto);

      expect(authService.login).toHaveBeenCalledWith(dto);
      expect(response).toBe(result);
    });
  });
});
