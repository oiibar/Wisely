import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TransactionService } from '../transaction/transaction.service';
import { CategoryService } from '../category/category.service';

@Injectable()
export class AuthorGuard implements CanActivate {
  constructor(
    private readonly transactionService: TransactionService,
    private readonly categoryService: CategoryService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const { id, type } = request.params;

    if (!user) {
      throw new BadRequestException('User not authenticated');
    }

    let entity;
    switch (type) {
      case 'transaction':
        entity = await this.transactionService.findOne(id);
        break;
      case 'category':
        entity = await this.categoryService.findOne(id);
        break;
      default:
        throw new NotFoundException(
          `${type.charAt(0).toUpperCase() + type.slice(1)} not found`,
        );
    }

    if (!entity) {
      throw new NotFoundException(
        `${type.charAt(0).toUpperCase() + type.slice(1)} not found`,
      );
    }

    const isOwner = await this.isOwner(entity, user);
    if (isOwner) return true;

    throw new BadRequestException(
      `You are not authorized to modify this ${type}`,
    );
  }

  private async isOwner(entity: any, user: any): Promise<boolean> {
    return entity.user?.id === user.id;
  }
}
