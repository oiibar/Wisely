import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CategoriesService } from '../categories/categories.service';
import { monthStart, nextMonthStart, toInt } from '../common/money/money';
import { BudgetResponse, UpsertBudgetDto } from './dto/budget.dto';
import { Budget } from './entities/budget.entity';

interface BudgetRow {
  id: string;
  month: string;
  categoryId: string;
  categoryName: string;
  limitCents: number;
  spentCents: string | null;
}

@Injectable()
export class BudgetsService {
  constructor(
    @InjectRepository(Budget) private readonly budgets: Repository<Budget>,
    private readonly categories: CategoriesService,
  ) {}

  /** Budgets of one month with what was actually spent, in a single query. */
  async list(userId: string, month: string): Promise<BudgetResponse[]> {
    const from = monthStart(month);
    const to = nextMonthStart(month);
    const rows = await this.budgets
      .createQueryBuilder('b')
      .innerJoin('b.category', 'c')
      .select('b.id', 'id')
      .addSelect(`to_char(b.month, 'YYYY-MM')`, 'month')
      .addSelect('c.id', 'categoryId')
      .addSelect('c.name', 'categoryName')
      .addSelect('b.limit_cents', 'limitCents')
      .addSelect(
        (sub) =>
          sub
            .select('SUM(t.amount_cents)')
            .from('transactions', 't')
            .where('t.user_id = b.user_id')
            .andWhere('t.category_id = b.category_id')
            .andWhere(`t.type = 'expense'`)
            .andWhere('t.occurred_on >= :from AND t.occurred_on < :to'),
        'spentCents',
      )
      .where('b.user_id = :userId AND b.month = :from', { userId, from, to })
      .orderBy('lower(c.name)', 'ASC')
      .getRawMany<BudgetRow>();
    return rows.map(toBudgetResponse);
  }

  /**
   * Creates or replaces the limit for (category, month). PUT semantics make
   * the call idempotent: repeating it leaves exactly one budget.
   */
  async upsert(userId: string, dto: UpsertBudgetDto): Promise<BudgetResponse> {
    await this.categories.assertOwned(userId, dto.categoryId);
    const month = monthStart(dto.month);
    await this.budgets
      .createQueryBuilder()
      .insert()
      .into(Budget)
      .values({ userId, categoryId: dto.categoryId, month, limitCents: dto.limitCents })
      .orUpdate(['limit_cents', 'updated_at'], ['user_id', 'category_id', 'month'])
      .execute();
    const all = await this.list(userId, dto.month);
    return all.find((b) => b.category.id === dto.categoryId) as BudgetResponse;
  }

  async remove(userId: string, id: string): Promise<void> {
    const { affected } = await this.budgets.delete({ id, userId });
    if (!affected) throw new NotFoundException('Budget not found');
  }
}

function toBudgetResponse(r: BudgetRow): BudgetResponse {
  const spent = toInt(r.spentCents);
  const limit = toInt(r.limitCents);
  return {
    id: r.id,
    month: r.month,
    category: { id: r.categoryId, name: r.categoryName },
    limitCents: limit,
    spentCents: spent,
    remainingCents: limit - spent,
  };
}
