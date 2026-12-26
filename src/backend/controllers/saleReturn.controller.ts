import type { RequestHandler } from 'express';
import type { SaleCancellationService } from '../../returns/saleCancellation.service';
import type { SaleReturnService } from '../../returns/saleReturn.service';
import { getCurrentUser } from '../middleware/authenticate';

type SaleIdParams = { id: string };

export class SaleReturnController {
  constructor(
    private readonly saleReturnService: SaleReturnService,
    private readonly saleCancellationService: SaleCancellationService,
  ) {}

  returnItems: RequestHandler<SaleIdParams> = async (req, res) => {
    const user = getCurrentUser(res);
    res.status(201).json(await this.saleReturnService.returnItems(user, req.params.id, req.body));
  };

  listReturns: RequestHandler<SaleIdParams> = async (req, res) => {
    res.status(200).json(await this.saleReturnService.listReturns(req.params.id));
  };

  cancelSale: RequestHandler<SaleIdParams> = async (req, res) => {
    const userId = getCurrentUser(res).id;
    res.status(200).json(await this.saleCancellationService.cancelSale(userId, req.params.id, req.body));
  };
}
