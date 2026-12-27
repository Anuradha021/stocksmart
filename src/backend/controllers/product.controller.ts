import type { RequestHandler } from 'express';
import type { ListProductsQueryDto } from '../dto/product.dto';
import type { ProductService } from '../services/product.service';
import { getCurrentUser } from '../middleware/authenticate';
import { getValidatedQuery } from '../middleware/validate';

type ProductIdParams = { id: string };

export class ProductController {
  constructor(private readonly productService: ProductService) {}

  createProduct: RequestHandler = async (req, res) => {
    res.status(201).json(await this.productService.createProduct(getCurrentUser(res).id, req.body));
  };

  listProducts: RequestHandler = async (_req, res) => {
    const filters = getValidatedQuery<ListProductsQueryDto>(res);
    res.status(200).json(await this.productService.listProducts(filters));
  };

  getProduct: RequestHandler<ProductIdParams> = async (req, res) => {
    res.status(200).json(await this.productService.getProduct(req.params.id));
  };

  updateProduct: RequestHandler<ProductIdParams> = async (req, res) => {
    const userId = getCurrentUser(res).id;
    res.status(200).json(await this.productService.updateProduct(userId, req.params.id, req.body));
  };

  deactivateProduct: RequestHandler<ProductIdParams> = async (req, res) => {
    const userId = getCurrentUser(res).id;
    res.status(200).json(await this.productService.deactivateProduct(userId, req.params.id));
  };
}
