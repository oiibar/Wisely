import { applyDecorators } from '@nestjs/common';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Password policy, applied identically at signup, reset and change.
 * Length is the main defence; the character-class rules are deliberately
 * light (NIST 800-63B discourages heavy composition rules).
 */
export function IsStrongEnoughPassword() {
  return applyDecorators(
    IsString(),
    MinLength(PASSWORD_MIN_LENGTH, {
      message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters long`,
    }),
    MaxLength(PASSWORD_MAX_LENGTH, {
      message: `Password must not exceed ${PASSWORD_MAX_LENGTH} characters`,
    }),
    Matches(/[A-Za-z]/, { message: 'Password must contain at least one letter' }),
    Matches(/\d/, { message: 'Password must contain at least one number' }),
  );
}
