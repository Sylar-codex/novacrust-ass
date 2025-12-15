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
} from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { AuthGuard } from 'src/auth/guards/auth.guard';
import { ApiBearerAuth } from '@nestjs/swagger';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  async createAccount(@Body() createUserDto: CreateUserDto) {
    return this.userService.createAccount(createUserDto);
  }

  @Get('users')
  async getUsers() {
    return this.userService.getUsers();
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth('access-token')
  @Get('user-profile')
  async getUserProfile(@Req() req: any) {
    const id = req.user?.user?.id;
    return this.userService.getUserProfile(id);
  }
}
