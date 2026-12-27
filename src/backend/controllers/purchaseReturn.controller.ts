import type { RequestHandler } from 'express';
import type { PurchaseReturnService } from '../../returns/purchaseReturn.service';
import type { PageQueryDto } from '../dto/common.dto';
import { getCurrentUser } from '../middleware/authenticate';
import { getValidatedQuery } from '../middleware/validate';

export class PurchaseReturnController {
  constructor(private readonly purchaseReturnService: PurchaseReturnService) {}

  returnToSupplier: RequestHandler = async (req, res) => {
    const userId = getCurrentUser(res).id;
    res.status(201).json(await this.purchaseReturnService.returnToSupplier(userId, req.body));
  };

  listReturns: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.purchaseReturnService.listReturns(getValidatedQuery<PageQueryDto>(res)));
  };
}
