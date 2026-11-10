import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { IsStrongEnoughPassword } from '../../common/validators/password.validator';
import { USERNAME_PATTERN } from '../../users/dto/update-profile.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class SignupDto {
  @ApiProperty({ example: 'ada@example.com' })
  @Transform(trimLower)
  @IsEmail({}, { message: 'Enter a valid e-mail address' })
  @MaxLength(254)
  email: string;

  @ApiProperty({ example: 'ada', minLength: 3, maxLength: 20 })
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Username must be at least 3 characters long' })
  @MaxLength(20, { message: 'Username must not exceed 20 characters' })
  @Matches(USERNAME_PATTERN, {
    message: 'Username may only contain letters, numbers, dots, dashes and underscores',
  })
  username: string;

  @ApiProperty({ example: 'correct-horse-9', minLength: 8 })
  @IsStrongEnoughPassword()
  password: string;
}

export class LoginDto {
  @ApiProperty({ example: 'demo@wisely.dev' })
  @Transform(trimLower)
  @IsEmail({}, { message: 'Enter a valid e-mail address' })
  @MaxLength(254)
  email: string;

  @ApiProperty({ example: 'Demo-password-1' })
  @IsString()
  @MinLength(1, { message: 'Password is required' })
  @MaxLength(128)
  password: string;
}

export class TokenDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  @MaxLength(128)
  token: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'ada@example.com' })
  @Transform(trimLower)
  @IsEmail({}, { message: 'Enter a valid e-mail address' })
  @MaxLength(254)
  email: string;
}

export class ResetPasswordDto extends TokenDto {
  @ApiProperty({ minLength: 8 })
  @IsStrongEnoughPassword()
  password: string;
}
