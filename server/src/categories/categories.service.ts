import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { toInt } from '../common/money/money';
import { CategoryResponse } from './dto/category.dto';
import { Category } from './entities/category.entity';

/** A user may keep a generous but finite number of categories. */
export const MAX_CATEGORIES = 100;

const isUniqueViolation = (err: unknown) =>
  err instanceof QueryFailedError && (err as QueryFailedError & { code?: string }).code === '23505';

interface CategoryRow {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  transactionCount: string;
}

/**
 * Every method is scoped by the owner's id, so another user's category is
 * indistinguishable from one that does not exist (404).
 */
@Injectable()
export class CategoriesService {
  constructor(@InjectRepository(Category) private readonly categories: Repository<Category>) {}

  async list(userId: string): Promise<CategoryResponse[]> {
    // One grouped query instead of loading every transaction (no N+1).
    const rows = await this.categories
      .createQueryBuilder('c')
      .select('c.id', 'id')
      .addSelect('c.name', 'name')
      .addSelect('c.created_at', 'createdAt')
      .addSelect('c.updated_at', 'updatedAt')
      .addSelect(
        (sub) => sub.select('COUNT(*)').from('transactions', 't').where('t.category_id = c.id'),
        'transactionCount',
      )
      .where('c.user_id = :userId', { userId })
      .orderBy('lower(c.name)', 'ASC')
      .getRawMany<CategoryRow>();
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      transactionCount: toInt(r.transactionCount),
      createdAt: new Date(r.createdAt).toISOString(),
      updatedAt: new Date(r.updatedAt).toISOString(),
    }));
  }

  async create(userId: string, name: string): Promise<CategoryResponse> {
    if ((await this.categories.count({ where: { userId } })) >= MAX_CATEGORIES) {
      throw new ConflictException(`You can keep at most ${MAX_CATEGORIES} categories`);
    }
    try {
      const saved = await this.categories.save(this.categories.create({ userId, name }));
      return this.toResponse(saved, 0);
    } catch (err) {
      if (isUniqueViolation(err)) throw this.duplicate(name);
      throw err;
    }
  }

  async rename(userId: string, id: string, name: string): Promise<CategoryResponse> {
    const category = await this.getOwned(userId, id);
    category.name = name;
    try {
      const saved = await this.categories.save(category);
      return this.toResponse(saved, await this.countTransactions(id));
    } catch (err) {
      if (isUniqueViolation(err)) throw this.duplicate(name);
      throw err;
    }
  }

  /** Transactions stay, uncategorised; budgets cascade (see the migration). */
  async remove(userId: string, id: string): Promise<void> {
    const { affected } = await this.categories.delete({ id, userId });
    if (!affected) throw new NotFoundException('Category not found');
  }

  /** Throws 404 unless the category exists and belongs to the user. */
  async assertOwned(userId: string, id: string): Promise<void> {
    if (!(await this.categories.exist({ where: { id, userId } }))) {
      throw new NotFoundException('Category not found');
    }
  }

  private async getOwned(userId: string, id: string): Promise<Category> {
    const category = await this.categories.findOne({ where: { id, userId } });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  private async countTransactions(categoryId: string): Promise<number> {
    const row = await this.categories.manager
      .createQueryBuilder()
      .select('COUNT(*)', 'count')
      .from('transactions', 't')
      .where('t.category_id = :categoryId', { categoryId })
      .getRawOne<{ count: string }>();
    return toInt(row?.count);
  }

  private duplicate(name: string) {
    return new ConflictException(`A category named "${name}" already exists`);
  }

  private toResponse(c: Category, transactionCount: number): CategoryResponse {
    return {
      id: c.id,
      name: c.name,
      transactionCount,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    };
  }
}
