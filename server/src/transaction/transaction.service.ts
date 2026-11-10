import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Transaction } from './entities/transaction.entity';
import { Repository } from 'typeorm';

@Injectable()
export class TransactionService {
  constructor(
      @InjectRepository(Transaction)
      private readonly transactionRepository: Repository<Transaction>,
  ) {}

  async create(createTransactionDto: CreateTransactionDto, id: number) {
    const newTransaction = this.transactionRepository.create({
      title: createTransactionDto.title,
      amount: createTransactionDto.amount,
      type: createTransactionDto.type,
      category: { id: +createTransactionDto.category.id },
      user: { id },
    });

    try {
      return await this.transactionRepository.save(newTransaction);
    } catch (error) {
      throw new BadRequestException('Something went wrong during transaction creation!');
    }
  }

  async findAll(id: number) {
    return await this.transactionRepository.find({
      where: { user: { id } },
      relations: { category: true },
      order: { created_at: 'DESC' },
    });
  }

  async findOne(id: number) {
    try {
      return this.transactionRepository.findOneOrFail({
        where: { id },
        relations: { user: true, category: true },
      });
    } catch (error) {
      throw new NotFoundException('Transaction not found!');
    }
  }

  async update(id: number, updateTransactionDto: UpdateTransactionDto) {
    const transaction = await this.transactionRepository.findOne({ where: { id } });
    if (!transaction) throw new NotFoundException('Transaction not found!');

    await this.transactionRepository.update(id, updateTransactionDto);
    return { message: 'Transaction updated successfully' };
  }

  async remove(id: number) {
    const transaction = await this.transactionRepository.findOne({ where: { id } });
    if (!transaction) throw new NotFoundException('Transaction not found!');

    await this.transactionRepository.delete(id);
    return { message: 'Transaction deleted successfully' };
  }

  async findAllWithPagination(id: number, page: number, limit: number) {
    const [transactions, total] = await this.transactionRepository.findAndCount({
      where: { user: { id } },
      relations: { category: true },
      order: { created_at: 'DESC' },
      take: limit,
      skip: (page - 1) * limit,
    });

    return {
      transactions,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findAllByType(id: number, type: string) {
    const transactions = await this.transactionRepository.find({
      where: { user: { id }, type },
    });

    const total = transactions.reduce((acc, obj) => acc + obj.amount, 0);
    return { totalAmount: total };
  }
}
