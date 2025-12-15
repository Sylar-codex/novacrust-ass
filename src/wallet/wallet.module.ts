import { Module } from '@nestjs/common';
import { WalletService } from './wallet.service';
import { WalletController } from './wallet.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Wallet } from './entities/wallet.entity';
import { User } from 'src/user/entities/user.entity';
import { Transaction } from './entities/transaction.entity';
import { TransferService } from './transfer/transfer.service';
import { RedisModule } from 'src/config/redis/redis.module';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { UtilModule } from 'src/utility/utlilFunc.module';
import { EmailModule } from 'src/utility/email/email.module';
import { TransferController } from './transfer/transer.controller';

@Module({
  imports: [
    RedisModule,
    UtilModule,
    EmailModule,
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([Wallet, User, Transaction]),
  ],
  controllers: [WalletController, TransferController],
  providers: [WalletService, TransferService],
  exports: [WalletService],
})
export class WalletModule {}
