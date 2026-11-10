import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { Repository } from 'typeorm';
import { Category } from './entities/category.entity';
import { InjectRepository } from '@nestjs/typeorm';

@Injectable()
export class CategoryService {
  constructor(
      @InjectRepository(Category)
      private readonly categoryRepository: Repository<Category>,
  ) {}

  async create(createCategoryDto: CreateCategoryDto, id: number) {
    const isExist = await this.categoryRepository.findOne({
      where: { user: { id }, title: createCategoryDto.title },
    });

    if (isExist) {
      throw new BadRequestException(`Category "${createCategoryDto.title}" already exists.`);
    }

    const newCategory = this.categoryRepository.create({
      title: createCategoryDto.title,
      user: { id },
    });

    return await this.categoryRepository.save(newCategory);
  }

  async findAll(id: number) {
    return await this.categoryRepository.find({
      where: { user: { id } },
      relations: ['transactions'],  // Can be optimized or paginated for large datasets
    });
  }

  async findOne(id: number) {
    try {
      return this.categoryRepository.findOneOrFail({
        where: { id },
        relations: ['user', 'transactions'],
      });
    } catch (error) {
      throw new NotFoundException('Category not found!');
    }
  }

  async update(id: number, updateCategoryDto: UpdateCategoryDto) {
    const category = await this.categoryRepository.findOne({
      where: {id}
    });
    if (!category) throw new NotFoundException('Category not found!');

    return await this.categoryRepository.update(id, updateCategoryDto);
  }

  async remove(id: number) {
    const category = await this.categoryRepository.findOne({
      where: {id}
    });
    if (!category) throw new NotFoundException('Category not found!');

    return await this.categoryRepository.delete(id);
  }
}
