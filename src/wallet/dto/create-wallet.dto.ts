import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsNumber,
} from 'class-validator';

export class CreateWalletDto {
  @ApiProperty()
  @IsNumber()
  @IsNotEmpty()
  user_id: number;
}
