import { Test, TestingModule } from '@nestjs/testing';
import { TransferController } from './transer.controller';
import { TransferService } from './transfer.service';
import { InitiateTransferDto, VerifyTransferDto } from '../dto/transfer.dto';
import { JwtService } from '@nestjs/jwt';

describe('TransferController', () => {
  let controller: TransferController;
  let service: TransferService;

  const mockTransferService = {
    initiateTransfer: jest.fn(),
    verifyTransfer: jest.fn(),
  };

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [TransferController],
      providers: [
        { provide: TransferService, useValue: mockTransferService },
        { provide: JwtService, useValue: { signAsync: jest.fn() } },
      ],
    }).compile();

    controller = moduleRef.get<TransferController>(TransferController);
    service = moduleRef.get<TransferService>(TransferService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('initiate', () => {
    it('should call transferService.initiateTransfer with user id and dto', async () => {
      const dto: InitiateTransferDto = {
        amount: 100,
        toUserAccountNumber: 'recipient123',
        pin: '1234',
      };
      const req = { user: { user: { id: 1 } } };
      const result = { status: 'success' };

      mockTransferService.initiateTransfer.mockResolvedValue(result);

      const response = await controller.initiate(req, dto);

      expect(service.initiateTransfer).toHaveBeenCalledWith(1, dto);
      expect(response).toBe(result);
    });
  });

  describe('verify', () => {
    it('should call transferService.verifyTransfer with dto', async () => {
      const dto: VerifyTransferDto = { transferId: 'tx123', otp: '123456' };
      const result = { status: 'verified' };

      mockTransferService.verifyTransfer.mockResolvedValue(result);

      const response = await controller.verify(dto);

      expect(service.verifyTransfer).toHaveBeenCalledWith(dto);
      expect(response).toBe(result);
    });
  });
});
