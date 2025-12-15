import { Test, TestingModule } from '@nestjs/testing';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { AuthGuard } from 'src/auth/guards/auth.guard';
import { ExecutionContext } from '@nestjs/common';

const mockUserService = () => ({
  createAccount: jest.fn(),
  getUsers: jest.fn(),
  getUserProfile: jest.fn(),
});

describe('UserController', () => {
  let userController: UserController;
  let userService: ReturnType<typeof mockUserService>;

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [UserController],
      providers: [{ provide: UserService, useFactory: mockUserService }],
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest();
          req.user = { user: { id: 1 } };
          return true;
        },
      })
      .compile();

    userController = moduleRef.get<UserController>(UserController);
    userService = moduleRef.get(UserService);
  });

  it('should be defined', () => {
    expect(userController).toBeDefined();
  });

  describe('createAccount', () => {
    it('should call userService.createAccount with correct DTO', async () => {
      const dto: CreateUserDto = {
        fullName: 'John Does',
        email: 'john@example.com',
        password: 'pass123',
        pin: '1234',
      };
      const result = { id: 1, ...dto };
      userService.createAccount.mockResolvedValue(result);

      const response = await userController.createAccount(dto);
      expect(response).toEqual(result);
      expect(userService.createAccount).toHaveBeenCalledWith(dto);
    });
  });

  describe('getUsers', () => {
    it('should call userService.getUsers', async () => {
      const users = [{ id: 1, firstName: 'Alice' }];
      userService.getUsers.mockResolvedValue(users);

      const response = await userController.getUsers();
      expect(response).toEqual(users);
      expect(userService.getUsers).toHaveBeenCalled();
    });
  });

  describe('getUserProfile', () => {
    it('should call userService.getUserProfile with correct user id', async () => {
      const profile = { id: 1, firstName: 'John' };
      userService.getUserProfile.mockResolvedValue(profile);

      const req = { user: { user: { id: 1 } } };
      const response = await userController.getUserProfile(req as any);
      expect(response).toEqual(profile);
      expect(userService.getUserProfile).toHaveBeenCalledWith(1);
    });
  });
});
