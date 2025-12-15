import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
} from 'class-validator';

export class LoginDto {
  @ApiProperty()
  @IsNotEmpty({ message: 'Please enter a valid email' })
  @IsEmail()
  email: string;

  @ApiProperty()
  @IsNotEmpty({ message: 'password cannot be empty' })
  @IsString()
  password: string;
}
