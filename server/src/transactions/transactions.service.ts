import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { CategoriesService } from '../categories/categories.service';
import { csvLine } from '../common/csv/csv';
import { Paginated } from '../common/dto/pagination.dto';
import { centsToDecimal } from '../common/money/money';
import {
  CreateTransactionDto,
  ListTransactionsQueryDto,
  TransactionFilterDto,
  TransactionResponse,
  UNCATEGORISED,
  UpdateTransactionDto,
} from './dto/transaction.dto';
import { Transaction } from './entities/transaction.entity';

export interface CreateTransactionResult {
  transaction: TransactionResponse;
  /** false when the clientId was already used (idempotent replay). */
  created: boolean;
}

export const CSV_HEADER = ['date', 'type', 'title', 'category', 'amount', 'note'];
const EXPORT_BATCH = 1000;

/** Escapes LIKE wildcards so user input is matched literally. */
const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Explicit mapping: entities are never serialised directly. */
export function toTransactionResponse(t: Transaction): TransactionResponse {
  return {
    id: t.id,
    clientId: t.clientId,
    type: t.type,
    title: t.title,
    amountCents: t.amountCents,
    occurredOn: t.occurredOn,
    note: t.note,
    category: t.category ? { id: t.category.id, name: t.category.name } : null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

/**
 * Every method takes the owner's id and scopes its query by it, so a
 * transaction of another user is indistinguishable from a missing one (404).
 */
@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Transaction) private readonly transactions: Repository<Transaction>,
    private readonly categories: CategoriesService,
  ) {}

  async create(userId: string, dto: CreateTransactionDto): Promise<CreateTransactionResult> {
    this.assertRange(dto.occurredOn);
    if (dto.categoryId) await this.categories.assertOwned(userId, dto.categoryId);

    const inserted = await this.transactions
      .createQueryBuilder()
      .insert()
      .into(Transaction)
      .values({
        userId,
        clientId: dto.clientId,
        type: dto.type,
        title: dto.title,
        amountCents: dto.amountCents,
        occurredOn: dto.occurredOn,
        categoryId: dto.categoryId ?? null,
        note: dto.note ?? null,
      })
      .orIgnore() // ON CONFLICT DO NOTHING on (user_id, client_id)
      .returning('id')
      .execute();

    const created = inserted.raw.length > 0;
    const transaction = await this.transactions.findOneOrFail({
      where: { userId, clientId: dto.clientId },
      relations: { category: true },
    });

    // Same idempotency key with a different payload is a client bug, not a retry.
    if (
      !created &&
      (transaction.amountCents !== dto.amountCents ||
        transaction.type !== dto.type ||
        transaction.occurredOn !== dto.occurredOn)
    ) {
      throw new ConflictException('clientId was already used for a different transaction');
    }
    return { transaction: toTransactionResponse(transaction), created };
  }

  async list(
    userId: string,
    query: ListTransactionsQueryDto,
  ): Promise<Paginated<TransactionResponse>> {
    const direction = query.order === 'asc' ? 'ASC' : 'DESC';
    const qb = this.filtered(userId, query).leftJoinAndSelect('t.category', 'category');
    if (query.sort === 'amount') qb.orderBy('t.amountCents', direction);
    else qb.orderBy('t.occurredOn', direction);
    // Tie-breakers make the order total so pages never overlap or skip rows.
    qb.addOrderBy('t.createdAt', direction).addOrderBy('t.id', direction);

    const [rows, total] = await qb
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return {
      items: rows.map(toTransactionResponse),
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }

  async get(userId: string, id: string): Promise<TransactionResponse> {
    return toTransactionResponse(await this.getOwned(userId, id));
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateTransactionDto,
  ): Promise<TransactionResponse> {
    const transaction = await this.getOwned(userId, id);
    if (dto.occurredOn !== undefined) this.assertRange(dto.occurredOn);
    if (dto.categoryId) await this.categories.assertOwned(userId, dto.categoryId);

    if (dto.type !== undefined) transaction.type = dto.type;
    if (dto.title !== undefined) transaction.title = dto.title;
    if (dto.amountCents !== undefined) transaction.amountCents = dto.amountCents;
    if (dto.occurredOn !== undefined) transaction.occurredOn = dto.occurredOn;
    if (dto.note !== undefined) transaction.note = dto.note ?? null;
    if (dto.categoryId !== undefined) {
      transaction.categoryId = dto.categoryId ?? null;
      delete transaction.category; // let the relation reload from the new id
    }

    await this.transactions.save(transaction);
    return toTransactionResponse(await this.getOwned(userId, id));
  }

  async remove(userId: string, id: string): Promise<void> {
    const { affected } = await this.transactions.delete({ id, userId });
    if (!affected) throw new NotFoundException('Transaction not found');
  }

  /**
   * Streams CSV in batches so memory stays flat regardless of history size.
   * The filter is validated eagerly: once streaming starts the status is
   * already 200, so a later error could only abort the download.
   */
  exportCsv(userId: string, filter: TransactionFilterDto): AsyncGenerator<string> {
    this.assertFilterRange(filter);
    return this.csvChunks(userId, filter);
  }

  private async *csvChunks(userId: string, filter: TransactionFilterDto): AsyncGenerator<string> {
    yield csvLine(CSV_HEADER) + '\r\n';
    for (let offset = 0; ; offset += EXPORT_BATCH) {
      const batch = await this.filtered(userId, filter)
        .leftJoinAndSelect('t.category', 'category')
        .orderBy('t.occurredOn', 'ASC')
        .addOrderBy('t.createdAt', 'ASC')
        .addOrderBy('t.id', 'ASC')
        .skip(offset)
        .take(EXPORT_BATCH)
        .getMany();
      if (!batch.length) return;
      yield batch.map(toCsvRow).join('\r\n') + '\r\n';
      if (batch.length < EXPORT_BATCH) return;
    }
  }

  /** WHERE clause shared by list, export and (indirectly) the reports. */
  private filtered(userId: string, f: TransactionFilterDto): SelectQueryBuilder<Transaction> {
    this.assertFilterRange(f);
    const qb = this.transactions.createQueryBuilder('t').where('t.user_id = :userId', { userId });
    if (f.from) qb.andWhere('t.occurred_on >= :from', { from: f.from });
    if (f.to) qb.andWhere('t.occurred_on <= :to', { to: f.to });
    if (f.type) qb.andWhere('t.type = :type', { type: f.type });
    if (f.categoryId === UNCATEGORISED) qb.andWhere('t.category_id IS NULL');
    else if (f.categoryId) qb.andWhere('t.category_id = :categoryId', { categoryId: f.categoryId });
    if (f.q) {
      qb.andWhere("(t.title ILIKE :q ESCAPE '\\' OR t.note ILIKE :q ESCAPE '\\')", {
        q: likePattern(f.q),
      });
    }
    return qb;
  }

  private assertFilterRange(f: TransactionFilterDto) {
    if (f.from && f.to && f.from > f.to) {
      throw new BadRequestException('from must not be after to');
    }
  }

  private async getOwned(userId: string, id: string): Promise<Transaction> {
    const transaction = await this.transactions.findOne({
      where: { id, userId },
      relations: { category: true },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');
    return transaction;
  }

  /** Rejects dates far outside any plausible personal-finance history. */
  private assertRange(date: string) {
    if (date < '1970-01-01' || date > '2100-12-31') {
      throw new BadRequestException('Date must be between 1970-01-01 and 2100-12-31');
    }
  }
}

/** One CSV line per transaction; expenses are negative so a sum gives the balance. */
export function toCsvRow(t: Transaction): string {
  const signed = t.type === 'expense' ? -t.amountCents : t.amountCents;
  return csvLine([
    t.occurredOn,
    t.type,
    t.title,
    t.category?.name ?? '',
    centsToDecimal(signed),
    t.note ?? '',
  ]);
}
