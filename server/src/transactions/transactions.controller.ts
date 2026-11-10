import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Readable } from 'stream';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  CreateTransactionDto,
  ListTransactionsQueryDto,
  TransactionFilterDto,
  UpdateTransactionDto,
} from './dto/transaction.dto';
import { TransactionsService } from './transactions.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Thin HTTP layer: validation in DTOs, rules and ownership in the service. */
@ApiTags('transactions')
@UseGuards(JwtAuthGuard)
@Controller({ path: 'transactions', version: '1' })
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Get()
  @ApiOperation({ summary: "List the current user's transactions (filter, sort, paginate)" })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListTransactionsQueryDto) {
    return this.transactions.list(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Record a transaction (idempotent on clientId)' })
  @ApiResponse({ status: 201, description: 'Created' })
  @ApiResponse({ status: 200, description: 'Already recorded with this clientId' })
  @ApiResponse({ status: 404, description: 'Category not found (or not yours)' })
  @ApiResponse({ status: 409, description: 'clientId reused for a different transaction' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTransactionDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { transaction, created } = await this.transactions.create(user.id, dto);
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return transaction;
  }

  @Get('export')
  @ApiOperation({ summary: 'Download the filtered transactions as CSV' })
  @ApiProduces('text/csv')
  @Header('Cache-Control', 'no-store')
  exportCsv(
    @CurrentUser() user: AuthenticatedUser,
    @Query() filter: TransactionFilterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Validates the filter first; CSV headers are only set once that passed,
    // so an error is still returned as JSON.
    const rows = this.transactions.exportCsv(user.id, filter);
    const date = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="wisely-transactions-${date}.csv"`);
    return new StreamableFile(Readable.from(rows));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one transaction' })
  @ApiResponse({ status: 404, description: 'Not found (or not yours)' })
  get(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string) {
    return this.transactions.get(user.id, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit a transaction' })
  @ApiResponse({ status: 404, description: 'Not found (or not yours)' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateTransactionDto,
  ) {
    return this.transactions.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a transaction' })
  @ApiResponse({ status: 404, description: 'Not found (or not yours)' })
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string) {
    await this.transactions.remove(user.id, id);
  }
}
