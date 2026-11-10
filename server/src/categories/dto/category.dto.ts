import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

export const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CategoryDto {
  @ApiProperty({ example: 'Groceries', minLength: 1, maxLength: 40 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Name is required' })
  @MaxLength(40, { message: 'Name must not exceed 40 characters' })
  name: string;
}

export interface CategoryResponse {
  id: string;
  name: string;
  /** Number of transactions currently in the category. */
  transactionCount: number;
  createdAt: string;
  updatedAt: string;
}
