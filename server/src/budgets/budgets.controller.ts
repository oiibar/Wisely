import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { BudgetsService } from './budgets.service';
import { MonthQueryDto, UpsertBudgetDto } from './dto/budget.dto';

const uuid = new ParseUUIDPipe({ version: '4' });

@ApiTags('budgets')
@UseGuards(JwtAuthGuard)
@Controller({ path: 'budgets', version: '1' })
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get()
  @ApiOperation({ summary: 'Budgets of a month with spent and remaining amounts' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: MonthQueryDto) {
    return this.budgets.list(user.id, query.month);
  }

  @Put()
  @ApiOperation({ summary: 'Set the monthly limit of a category (create or replace)' })
  @ApiResponse({ status: 404, description: 'Category not found (or not yours)' })
  upsert(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertBudgetDto) {
    return this.budgets.upsert(user.id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a budget' })
  @ApiResponse({ status: 404, description: 'Not found (or not yours)' })
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string) {
    await this.budgets.remove(user.id, id);
  }
}
