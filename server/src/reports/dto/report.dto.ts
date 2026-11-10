import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsISO8601, IsInt, IsOptional, Max, Min } from 'class-validator';

const isoDate = { strict: true, strictSeparator: true };

export class SummaryQueryDto {
  @ApiProperty({ format: 'date', example: '2026-11-01', description: 'Inclusive' })
  @IsISO8601(isoDate, { message: 'from must be a valid YYYY-MM-DD date' })
  from: string;

  @ApiProperty({ format: 'date', example: '2026-11-30', description: 'Inclusive' })
  @IsISO8601(isoDate, { message: 'to must be a valid YYYY-MM-DD date' })
  to: string;
}

export class MonthlyQueryDto {
  @ApiPropertyOptional({ default: 6, minimum: 1, maximum: 24 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  months: number = 6;
}

export interface CategoryBreakdown {
  /** null = uncategorised */
  categoryId: string | null;
  name: string | null;
  incomeCents: number;
  expenseCents: number;
}

export interface SummaryResponse {
  from: string;
  to: string;
  incomeCents: number;
  expenseCents: number;
  balanceCents: number;
  transactionCount: number;
  byCategory: CategoryBreakdown[];
}

export interface MonthlyPoint {
  month: string;
  incomeCents: number;
  expenseCents: number;
}
