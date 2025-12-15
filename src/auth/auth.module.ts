import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { OtpCode } from 'src/user/entities/otp.entity';
import { User } from 'src/user/entities/user.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmailModule } from 'src/utility/email/email.module';
import { UtilModule } from 'src/utility/utlilFunc.module';

@Module({
  imports: [TypeOrmModule.forFeature([User, OtpCode]), EmailModule, UtilModule],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
