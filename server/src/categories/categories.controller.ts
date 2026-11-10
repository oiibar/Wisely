import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CategoriesService } from './categories.service';
import { CategoryDto } from './dto/category.dto';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Thin HTTP layer: validation in DTOs, rules and ownership in the service. */
@ApiTags('categories')
@UseGuards(JwtAuthGuard)
@Controller({ path: 'categories', version: '1' })
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: "The current user's categories with transaction counts" })
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.categories.list(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a category' })
  @ApiResponse({ status: 409, description: 'Name already used (case-insensitive) or limit hit' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CategoryDto) {
    return this.categories.create(user.id, dto.name);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename a category' })
  @ApiResponse({ status: 404, description: 'Not found (or not yours)' })
  rename(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', uuid) id: string,
    @Body() dto: CategoryDto,
  ) {
    return this.categories.rename(user.id, id, dto.name);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a category (its transactions become uncategorised, its budgets are removed)',
  })
  @ApiResponse({ status: 404, description: 'Not found (or not yours)' })
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string) {
    await this.categories.remove(user.id, id);
  }
}
