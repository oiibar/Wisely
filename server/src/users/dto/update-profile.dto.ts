import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;

/** Currencies offered in the UI. Display only: amounts are never converted. */
export const CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'KZT',
  'RUB',
  'TRY',
  'JPY',
  'CNY',
  'INR',
  'CAD',
  'AUD',
  'CHF',
] as const;

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'ada', minLength: 3, maxLength: 20 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3, { message: 'Username must be at least 3 characters long' })
  @MaxLength(20, { message: 'Username must not exceed 20 characters' })
  @Matches(USERNAME_PATTERN, {
    message: 'Username may only contain letters, numbers, dots, dashes and underscores',
  })
  username?: string;

  @ApiPropertyOptional({ enum: CURRENCIES, example: 'EUR' })
  @IsOptional()
  @IsIn(CURRENCIES, { message: `Currency must be one of ${CURRENCIES.join(', ')}` })
  currency?: string;
}
