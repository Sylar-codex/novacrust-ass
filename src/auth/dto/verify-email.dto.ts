import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
} from 'class-validator';

export class VerifyEmailDto {
  @ApiProperty()
  @IsNotEmpty({ message: 'otp cannot be empty' })
  @IsString()
  otpCode: string;

  @ApiProperty()
  @IsNotEmpty({ message: 'Please enter a valid email' })
  @IsEmail()
  email: string;
}
