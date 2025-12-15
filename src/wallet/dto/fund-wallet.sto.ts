import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsNumber,
  IsPositive,
} from 'class-validator';
import { TransactionType } from 'src/utility/enums/enum';

export class WalletTransaction {
  @ApiProperty()
  @IsNotEmpty()
  @IsNumber()
  @IsPositive({ message: 'Amount must be greater than zero' })
  amount: number;
}
