import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { CreateAuthDto } from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { User } from 'src/user/entities/user.entity';
import { OtpCode } from 'src/user/entities/otp.entity';
import { EmailService } from 'src/utility/email/email.service';
import { JwtService } from '@nestjs/jwt';
import {
  EmailOptions,
  IResponse,
  JwtUserPayload,
} from 'src/interface/interface';
import * as bcrypt from 'bcrypt';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { LoginDto } from './dto/login.dto';
import { EmailTemplates } from 'src/utility/enums/enum';
import { UtilService } from 'src/utility/utilFunc.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,

    @InjectRepository(OtpCode)
    private otpRepository: Repository<OtpCode>,
    private readonly dataSource: DataSource,

    private readonly emailService: EmailService,
    private jwtService: JwtService,
    private util: UtilService,
  ) {}

  create(createAuthDto: CreateAuthDto) {
    return 'This action adds a new auth';
  }

  async login(body: LoginDto): Promise<IResponse> {
    const { email, password } = body;
    const lowerEmail = email.toLowerCase();

    // check if user with email exists
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .leftJoinAndSelect('user.wallet', 'wallet')
      .leftJoinAndSelect('user.transaction', 'transaction')
      .where('user.email = :email', { email: lowerEmail })
      .getOne();

    if (!user)
      throw new UnauthorizedException('Email is incorrect or does not exist');

    if (user && !user.emailVerified)
      throw new UnauthorizedException('Please verify your email to continue');

    // validate user password
    const isValidPassword = await this.validatePassword(
      user.password,
      password,
    );

    if (!isValidPassword) throw new UnauthorizedException('Invalid password');

    const savedUser = await this.userRepository.save(user);
    await this.two_factor_auth(savedUser);
    return { message: 'You have just received an email to confirm your login' };
  }

  async two_factor_auth(user: User) {
    const otpCode = this.util.generateOtp();
    // Save OTP in OTP table
    const otp = this.otpRepository.create({
      user: { id: user.id },
      otpCode: otpCode,
    });

    await this.otpRepository.save(otp);

    // };
    const emailOptions: EmailOptions = {
      subject: 'Bullafric - Verify It is really you',
      template: EmailTemplates.CONFIRMATION,
      recipient: user.email.toLowerCase(),
      firstName: user.firstName,
      param: otpCode,
    };

    const emailSent = await this.emailService.sendMail(emailOptions);
    if (!emailSent) {
      console.error(`Failed to send signup email to user: ${user.email}`);
    }

    return { message: '2 Factor verification email sent' };
  }

  async verifyEmail(payload: VerifyEmailDto): Promise<IResponse> {
    const { email, otpCode } = payload;
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      // Check if OTP exists and is not used
      const otp = await queryRunner.manager.findOne(OtpCode, {
        where: { otpCode: otpCode, isUsed: false },
        relations: ['user'],
      });
      if (!otp) throw new BadRequestException('Invalid or expired OTP code');

      if (otp.user.email !== email)
        throw new BadRequestException('Invalid or expired OTP code');

      const user = await queryRunner.manager.findOne(User, {
        where: { email },
      });

      if (!user) throw new NotFoundException('User with email not found');

      // Activate user
      user.emailVerified = true;
      await queryRunner.manager.save(user);

      // Mark OTP as used
      otp.isUsed = true;
      await queryRunner.manager.save(otp);

      // Login user
      const userJwt: JwtUserPayload = {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      };

      const access_token = await this.jwtService.signAsync({ user: userJwt });

      await queryRunner.commitTransaction();

      const result = {
        access_token,
        user: userJwt,
      };

      return { message: 'Email verified successfully', data: result };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async validatePassword(hashedPassword: string, plainPassword: string) {
    const isValidPassword = await bcrypt.compare(plainPassword, hashedPassword);
    if (isValidPassword) {
      return true;
    }
    return false;
  }
}
