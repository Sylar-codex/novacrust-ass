import { Test, TestingModule } from '@nestjs/testing';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';
import { CreateWalletDto } from './dto/create-wallet.dto';
import { WalletTransaction } from './dto/fund-wallet.sto';
import { JwtService } from '@nestjs/jwt';

describe('WalletController', () => {
  let controller: WalletController;
  let service: WalletService;

  const mockWalletService = {
    create: jest.fn(),
    fundWallet: jest.fn(),
    withdrawFromWallet: jest.fn(),
    findAllWallet: jest.fn(),
    findUserWallet: jest.fn(),
    getUserTransactionHistory: jest.fn(),
    getTransactionByReferenceId: jest.fn(),
  };

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [WalletController],
      providers: [
        { provide: WalletService, useValue: mockWalletService },
        { provide: JwtService, useValue: { signAsync: jest.fn() } },
      ],
    }).compile();

    controller = moduleRef.get<WalletController>(WalletController);
    service = moduleRef.get<WalletService>(WalletService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should call walletService.create with DTO', async () => {
      const dto: CreateWalletDto = { user_id: 1 };
      const result = { id: 1, ...dto };

      mockWalletService.create.mockResolvedValue(result);

      const response = await controller.create(dto);

      expect(service.create).toHaveBeenCalledWith(dto);
      expect(response).toBe(result);
    });
  });

  describe('fundWallet', () => {
    it('should call walletService.fundWallet with user_id and payload', async () => {
      const payload: WalletTransaction = { amount: 1000 };
      const req = { user: { user: { id: 1 } } };
      const result = { status: 'success' };

      mockWalletService.fundWallet.mockResolvedValue(result);

      const response = await controller.fundWallet(payload, req);

      expect(service.fundWallet).toHaveBeenCalledWith(1, payload);
      expect(response).toBe(result);
    });
  });

  describe('withdrawFromWallet', () => {
    it('should call walletService.withdrawFromWallet with user_id, pin, and payload', async () => {
      const payload: WalletTransaction = { amount: 500 };
      const req = { user: { user: { id: 1 } } };
      const pin = '1234';
      const result = { status: 'success' };

      mockWalletService.withdrawFromWallet.mockResolvedValue(result);

      const response = await controller.withdrawFromWallet(pin, payload, req);

      expect(service.withdrawFromWallet).toHaveBeenCalledWith(1, pin, payload);
      expect(response).toBe(result);
    });
  });

  describe('findAllWallet', () => {
    it('should call walletService.findAllWallet', async () => {
      const result = [{ id: 1, balance: 1000 }];

      mockWalletService.findAllWallet.mockResolvedValue(result);

      const response = await controller.findAllWallet();

      expect(service.findAllWallet).toHaveBeenCalled();
      expect(response).toBe(result);
    });
  });

  describe('findUserWallet', () => {
    it('should call walletService.findUserWallet with user_id and pin', async () => {
      const req = { user: { user: { id: 1 } } };
      const pin = '4321';
      const result = { id: 1, balance: 1000 };

      mockWalletService.findUserWallet.mockResolvedValue(result);

      const response = await controller.findUserWallet(pin, req);

      expect(service.findUserWallet).toHaveBeenCalledWith(1, pin);
      expect(response).toBe(result);
    });
  });

  describe('getuserTransactionHistory', () => {
    it('should call walletService.getUserTransactionHistory with user_id and options', async () => {
      const req = {
        user: { user: { id: 1 } },
      };

      const query = {
        page: '1',
        limit: '10',
      };

      const result = [{ id: 1, amount: 1000 }];

      mockWalletService.getUserTransactionHistory.mockResolvedValue(result);

      const response = await controller.getuserTransactionHistory(
        req as any,
        query,
      );

      expect(mockWalletService.getUserTransactionHistory).toHaveBeenCalledWith(
        1,
        { page: 1, limit: 10 },
      );

      expect(response).toBe(result);
    });
  });

  describe(' getTransactionByReferenceId', () => {
    it('should call walletService. getTransactionByReferenceId with referenceId', async () => {
      const referenceId = 'ref-1234';
      const result = [{ id: 1, referenceId, amount: 100 }];

      mockWalletService.getTransactionByReferenceId.mockResolvedValue(result);

      const response =
        await controller.getTransactionByReferenceId(referenceId);

      expect(service.getUserTransactionHistory).toHaveBeenCalledWith(1);
      expect(response).toBe(result);
    });
  });
});
