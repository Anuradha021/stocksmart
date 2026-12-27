import type { RequestHandler } from 'express';
import type { SaleService } from '../../billing/sale.service';
import type { PageQueryDto } from '../dto/common.dto';
import { getCurrentUser } from '../middleware/authenticate';
import { getValidatedQuery } from '../middleware/validate';

export class SaleController {
  constructor(private readonly saleService: SaleService) {}

  createSale: RequestHandler = async (req, res) => {
    res.status(201).json(await this.saleService.createSale(getCurrentUser(res), req.body));
  };

  listSales: RequestHandler = async (_req, res) => {
    const pageQuery = getValidatedQuery<PageQueryDto>(res);
    res.status(200).json(await this.saleService.listSales(getCurrentUser(res), pageQuery));
  };

  getSale: RequestHandler<{ id: string }> = async (req, res) => {
    res.status(200).json(await this.saleService.getSale(req.params.id));
  };
}
