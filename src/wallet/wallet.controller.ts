import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import { WalletService } from './wallet.service';
import { CreateWalletDto } from './dto/create-wallet.dto';
import { UpdateWalletDto } from './dto/update-wallet.dto';
import { WalletTransaction } from './dto/fund-wallet.sto';
import { AuthGuard } from 'src/auth/guards/auth.guard';
import { ApiBearerAuth } from '@nestjs/swagger';
import { TransactionQueryParam } from './dto/transaction-query-param.dto';

@Controller('wallet')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Post()
  async create(@Body() createWalletDto: CreateWalletDto) {
    return this.walletService.create(createWalletDto);
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth('access-token')
  @Patch('fund-wallet')
  async fundWallet(@Body() payload: WalletTransaction, @Req() req: any) {
    const user_id = req.user?.user?.id;
    return this.walletService.fundWallet(user_id, payload);
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth('access-token')
  @Patch('withdraw-from-wallet/:pin')
  async withdrawFromWallet(
    @Param('pin') pin: string,
    @Body() payload: WalletTransaction,
    @Req() req: any,
  ) {
    const user_id = req.user?.user?.id;
    return this.walletService.withdrawFromWallet(user_id, pin, payload);
  }

  @Get('get-all-wallets')
  async findAllWallet() {
    return this.walletService.findAllWallet();
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth('access-token')
  @Get('find-user-wallet/:pin')
  async findUserWallet(@Param('pin') pin: string, @Req() req: any) {
    const user_id = req.user?.user?.id;
    return this.walletService.findUserWallet(user_id, pin);
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth('access-token')
  @Get('get-user-transaction-history')
  async getuserTransactionHistory(
    @Req() req: any,
    @Query() query: TransactionQueryParam,
  ) {
    const user_id = req.user?.user?.id;
    const options = {
      page: query.page,
      limit: query.limit,
    };
    return this.walletService.getUserTransactionHistory(user_id, options);
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth('access-token')
  @Get('get-transaction/:referenceId')
  async getTransactionByReferenceId(@Param('referenceId') referenceId: string) {
    return this.walletService.getTransactionByReferenceId(referenceId);
  }
}
