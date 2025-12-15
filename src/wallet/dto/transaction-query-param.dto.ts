import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsNumber,
  IsPositive,
  IsNumberString,
} from 'class-validator';
import { TransactionType } from 'src/utility/enums/enum';

export class TransactionQueryParam {
  @ApiProperty()
  @IsOptional()
  @IsNumberString()
  page?: string;

  @ApiProperty()
  @IsOptional()
  @IsNumberString()
  limit?: string;
}
