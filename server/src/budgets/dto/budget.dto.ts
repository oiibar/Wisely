import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsUUID, Matches, Max, Min } from 'class-validator';

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
export const MAX_LIMIT_CENTS = 1_000_000_000;

export class MonthQueryDto {
  @ApiProperty({ example: '2026-11', description: 'Month as YYYY-MM' })
  @Matches(MONTH_PATTERN, { message: 'month must be formatted as YYYY-MM' })
  month: string;
}

export class UpsertBudgetDto extends MonthQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: 'Category must be a valid id' })
  categoryId: string;

  @ApiProperty({ example: 40000, description: 'Monthly limit in minor units (cents)' })
  @IsInt({ message: 'Limit must be a whole number of cents' })
  @Min(1, { message: 'Limit must be greater than zero' })
  @Max(MAX_LIMIT_CENTS, { message: 'Limit is too large' })
  limitCents: number;
}

export interface BudgetResponse {
  id: string;
  month: string;
  category: { id: string; name: string };
  limitCents: number;
  /** Sum of the category's expenses in the month. */
  spentCents: number;
  /** limit − spent; negative when over budget. */
  remainingCents: number;
}
