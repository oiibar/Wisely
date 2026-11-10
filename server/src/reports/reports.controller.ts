import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { MonthlyQueryDto, SummaryQueryDto } from './dto/report.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@UseGuards(JwtAuthGuard)
@Controller({ path: 'reports', version: '1' })
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Income, expense, balance and per-category totals for a date range' })
  summary(@CurrentUser() user: AuthenticatedUser, @Query() query: SummaryQueryDto) {
    return this.reports.summary(user.id, query.from, query.to);
  }

  @Get('monthly')
  @ApiOperation({ summary: 'Income and expense per month for the last N months (for charts)' })
  monthly(@CurrentUser() user: AuthenticatedUser, @Query() query: MonthlyQueryDto) {
    return this.reports.monthly(user.id, query.months);
  }
}
