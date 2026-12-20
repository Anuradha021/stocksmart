import type { RequestHandler } from 'express';
import type { StockService } from '../../inventory/stock.service';
import type { StockAdjustmentService } from '../../inventory/stockAdjustment.service';
import type { PageQueryDto } from '../dto/common.dto';
import { getCurrentUser } from '../middleware/authenticate';
import { getValidatedQuery } from '../middleware/validate';

export class StockController {
  constructor(
    private readonly stockService: StockService,
    private readonly stockAdjustmentService: StockAdjustmentService,
  ) {}

  listCurrentStock: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.stockService.listCurrentStock());
  };

  listBatches: RequestHandler<{ productId: string }> = async (req, res) => {
    res.status(200).json(await this.stockService.listBatches(req.params.productId));
  };

  adjustStock: RequestHandler = async (req, res) => {
    const userId = getCurrentUser(res).id;
    res.status(201).json(await this.stockAdjustmentService.adjustStock(userId, req.body));
  };

  listAdjustments: RequestHandler = async (_req, res) => {
    const pageQuery = getValidatedQuery<PageQueryDto>(res);
    res.status(200).json(await this.stockAdjustmentService.listAdjustments(pageQuery));
  };
}
