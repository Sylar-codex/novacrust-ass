import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsNumber,
  length,
  Matches,
  Length,
  IsNumberString,
  IsPositive,
} from 'class-validator';

export class InitiateTransferDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @Length(10, 10, { message: 'Account number must be exactly 10 digits' })
  @Matches(/^\d{10}$/, {
    message: 'Account number must contain only digits',
  })
  toUserAccountNumber: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsNumberString()
  @Length(4, 4, { message: 'PIN must be exactly 4 digits' })
  pin: string;

  @ApiProperty()
  @IsNumber()
  @IsNotEmpty()
  @IsPositive({ message: 'Amount must be greater than zero' })
  amount: number;

  @ApiProperty()
  @IsOptional()
  @IsString()
  description?: string;
}

export class VerifyTransferDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  transferId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  otp: string;
}
