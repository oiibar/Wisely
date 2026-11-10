import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { currentMonth, toInt } from '../common/money/money';
import { CategoryBreakdown, MonthlyPoint, SummaryResponse } from './dto/report.dto';

/** Longest range a summary may cover; keeps the aggregation bounded. */
const MAX_RANGE_DAYS = 3660;

/** Shifts a YYYY-MM month by a number of months. */
export function addMonths(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/**
 * Read-only aggregates computed by Postgres (GROUP BY on the indexed
 * user/date range) rather than by loading rows into Node.
 */
@Injectable()
export class ReportsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async summary(userId: string, from: string, to: string): Promise<SummaryResponse> {
    if (from > to) throw new BadRequestException('from must not be after to');
    if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > MAX_RANGE_DAYS) {
      throw new BadRequestException('Range must not exceed 10 years');
    }

    const rows: Array<{
      categoryId: string | null;
      name: string | null;
      incomeCents: string;
      expenseCents: string;
      count: string;
    }> = await this.db.query(
      `SELECT t.category_id AS "categoryId",
              c.name        AS "name",
              COALESCE(SUM(t.amount_cents) FILTER (WHERE t.type = 'income'), 0)  AS "incomeCents",
              COALESCE(SUM(t.amount_cents) FILTER (WHERE t.type = 'expense'), 0) AS "expenseCents",
              COUNT(*) AS "count"
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.user_id = $1 AND t.occurred_on BETWEEN $2 AND $3
        GROUP BY t.category_id, c.name`,
      [userId, from, to],
    );

    const byCategory: CategoryBreakdown[] = rows
      .map((r) => ({
        categoryId: r.categoryId,
        name: r.name,
        incomeCents: toInt(r.incomeCents),
        expenseCents: toInt(r.expenseCents),
      }))
      .sort((a, b) => b.expenseCents - a.expenseCents || b.incomeCents - a.incomeCents);

    const incomeCents = byCategory.reduce((sum, r) => sum + r.incomeCents, 0);
    const expenseCents = byCategory.reduce((sum, r) => sum + r.expenseCents, 0);
    return {
      from,
      to,
      incomeCents,
      expenseCents,
      balanceCents: incomeCents - expenseCents,
      transactionCount: rows.reduce((sum, r) => sum + toInt(r.count), 0),
      byCategory,
    };
  }

  /** Income and expense per month for the last `months` months, zero-filled, oldest first. */
  async monthly(userId: string, months: number, now = new Date()): Promise<MonthlyPoint[]> {
    const last = currentMonth(now);
    const first = addMonths(last, -(months - 1));
    const rows: Array<{ month: string; incomeCents: string; expenseCents: string }> =
      await this.db.query(
        `SELECT to_char(date_trunc('month', t.occurred_on), 'YYYY-MM') AS "month",
                COALESCE(SUM(t.amount_cents) FILTER (WHERE t.type = 'income'), 0)  AS "incomeCents",
                COALESCE(SUM(t.amount_cents) FILTER (WHERE t.type = 'expense'), 0) AS "expenseCents"
           FROM transactions t
          WHERE t.user_id = $1 AND t.occurred_on >= $2 AND t.occurred_on < $3
          GROUP BY 1`,
        [userId, `${first}-01`, `${addMonths(last, 1)}-01`],
      );

    const byMonth = new Map(rows.map((r) => [r.month, r]));
    return Array.from({ length: months }, (_, i) => {
      const month = addMonths(first, i);
      const r = byMonth.get(month);
      return {
        month,
        incomeCents: toInt(r?.incomeCents),
        expenseCents: toInt(r?.expenseCents),
      };
    });
  }
}
