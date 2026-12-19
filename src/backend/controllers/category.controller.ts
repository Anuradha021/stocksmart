import type { RequestHandler } from 'express';
import type { CategoryService } from '../services/category.service';
import { getCurrentUser } from '../middleware/authenticate';

export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  createCategory: RequestHandler = async (req, res) => {
    res.status(201).json(await this.categoryService.createCategory(getCurrentUser(res).id, req.body));
  };

  listCategories: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.categoryService.listCategories());
  };

  updateCategory: RequestHandler<{ id: string }> = async (req, res) => {
    const userId = getCurrentUser(res).id;
    res.status(200).json(await this.categoryService.updateCategory(userId, req.params.id, req.body));
  };
}
