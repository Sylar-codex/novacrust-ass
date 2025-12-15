import { Module } from '@nestjs/common';
import { UtilService } from './utilFunc.service';

@Module({
  providers: [UtilService],
  exports: [UtilService],
})
export class UtilModule {}
