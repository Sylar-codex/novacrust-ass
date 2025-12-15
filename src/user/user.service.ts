import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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
import { EmailTemplates } from 'src/utility/enums/enum';
import { UtilService } from 'src/utility/utilFunc.service';
import { Wallet } from 'src/wallet/entities/wallet.entity';
import { WalletService } from 'src/wallet/wallet.service';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,

    @InjectRepository(OtpCode)
    private otpRepository: Repository<OtpCode>,

    private walletService: WalletService,

    private readonly emailService: EmailService,
    private jwtService: JwtService,
    private util: UtilService,
  ) {}

  async createAccount(createUserDto: CreateUserDto): Promise<IResponse> {
    const { fullName, email, password, pin } = createUserDto;

    // Check if user already exists
    const existingUser = await this.userRepository.findOne({
      where: [{ email: email.toLowerCase() }],
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists.');
    }

    // Get the first name and last name from createUserDto.fullName
    const nameParts = fullName.trim().split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    // Create user
    const user = this.userRepository.create({
      firstName,
      lastName,
      pin,
      email: email.toLowerCase(),
      password: password,
    });

    if (!user.accountNumber) {
      user.accountNumber = await this.generateUniqueAccountNumber();
    }

    const savedUser = await this.userRepository.save(user);

    // Generate 6 digit OTP code
    const otpCode = this.util.generateOtp();

    // Save OTP in OTP table
    const otp = this.otpRepository.create({
      user: { id: savedUser.id },
      otpCode: otpCode,
    });

    await this.otpRepository.save(otp);

    // Send OTP email
    const emailOptions: EmailOptions = {
      subject: 'Bullafric - Verify Your Email',
      template: EmailTemplates.SIGNUP,
      recipient: email.toLowerCase(),
      firstName: savedUser.firstName,
      param: otpCode,
    };

    const emailSent = await this.emailService.sendMail(emailOptions);
    if (!emailSent) {
      console.error(`Failed to send signup email to user: ${email}`);
    }

    //create wallet
    await this.walletService.create({ user_id: savedUser.id });

    return {
      message: 'Account created successfully, please verify your email.',
      data: { email: savedUser.email },
    };
  }

  async getUserProfile(user_id: number): Promise<IResponse> {
    const user = await this.userRepository.findOne({
      where: { id: user_id },
      relations: ['wallet', 'transaction'],
    });
    return { message: 'user profile retrieved', data: user };
  }

  async getUsers() {
    const user = await this.userRepository.find();
    return user;
  }

  async generateUniqueAccountNumber(): Promise<string> {
    while (true) {
      const acc = this.util.random10Digit();
      const existing = await this.userRepository.findOne({
        where: { accountNumber: acc },
      });

      if (!existing) return acc;
    }
  }
}
