import type { RequestHandler } from 'express';
import type { PurchaseService } from '../../inventory/purchase.service';
import type { PageQueryDto } from '../dto/common.dto';
import { getCurrentUser } from '../middleware/authenticate';
import { getValidatedQuery } from '../middleware/validate';

export class PurchaseController {
  constructor(private readonly purchaseService: PurchaseService) {}

  recordPurchase: RequestHandler = async (req, res) => {
    res.status(201).json(await this.purchaseService.recordPurchase(getCurrentUser(res).id, req.body));
  };

  listPurchases: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.purchaseService.listPurchases(getValidatedQuery<PageQueryDto>(res)));
  };

  getPurchase: RequestHandler<{ id: string }> = async (req, res) => {
    res.status(200).json(await this.purchaseService.getPurchase(req.params.id));
  };
}
