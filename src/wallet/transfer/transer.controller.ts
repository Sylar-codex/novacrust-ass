import { Controller, Post, Body, Req, UseGuards } from '@nestjs/common';
import { TransferService } from './transfer.service';
import { InitiateTransferDto, VerifyTransferDto } from '../dto/transfer.dto';
import { ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from 'src/auth/guards/auth.guard';

@UseGuards(AuthGuard)
@ApiBearerAuth('access-token')
@Controller('transfer')
export class TransferController {
  constructor(private transferService: TransferService) {}

  @Post('initiate')
  async initiate(@Req() req, @Body() dto: InitiateTransferDto) {
    const user_id = req.user?.user?.id;
    return this.transferService.initiateTransfer(user_id, dto);
  }

  @Post('verify')
  async verify(@Body() dto: VerifyTransferDto) {
    return this.transferService.verifyTransfer(dto);
  }
}
