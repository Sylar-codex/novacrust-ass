import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { OtpCode } from './entities/otp.entity';
import { DataSource } from 'typeorm';
import { User } from './entities/user.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmailModule } from 'src/utility/email/email.module';
import { UtilModule } from 'src/utility/utlilFunc.module';
import { WalletModule } from 'src/wallet/wallet.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, OtpCode]),
    EmailModule,
    UtilModule,
    WalletModule,
  ],
  controllers: [UserController],
  providers: [UserService],
})
export class UserModule {}
