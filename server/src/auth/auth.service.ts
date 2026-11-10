import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UserService } from 'src/user/user.service';
import { JwtService } from '@nestjs/jwt';
import { IUser } from 'src/types/types';
import * as argon2 from 'argon2';

@Injectable()
export class AuthService {
  constructor(
    private userService: UserService,
    private jwtService: JwtService,
  ) {}

  async validateUser(email: string, password: string): Promise<any> {
    const user = await this.userService.findOne(email);
    if (!user) {
      throw new UnauthorizedException('Email or password is incorrect');
    }

    const passwordVerify = await argon2.verify(user.password, password);
    if (!passwordVerify) {
      throw new UnauthorizedException('Email or password is incorrect');
    }

    return { id: user.id, email: user.email };
  }

  async login(user: IUser) {
    const payload = { id: user.id, email: user.email };
    return {
      id: user.id,
      email: user.email,
      token: this.jwtService.sign(payload),
    };
  }
}
