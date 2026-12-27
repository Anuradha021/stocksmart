import type { RequestHandler } from 'express';
import type { SupplierService } from '../services/supplier.service';
import { getCurrentUser } from '../middleware/authenticate';

type SupplierIdParams = { id: string };

export class SupplierController {
  constructor(private readonly supplierService: SupplierService) {}

  createSupplier: RequestHandler = async (req, res) => {
    res.status(201).json(await this.supplierService.createSupplier(getCurrentUser(res).id, req.body));
  };

  listSuppliers: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.supplierService.listSuppliers());
  };

  getSupplierHistory: RequestHandler<SupplierIdParams> = async (req, res) => {
    res.status(200).json(await this.supplierService.getSupplierHistory(req.params.id));
  };

  updateSupplier: RequestHandler<SupplierIdParams> = async (req, res) => {
    const userId = getCurrentUser(res).id;
    res.status(200).json(await this.supplierService.updateSupplier(userId, req.params.id, req.body));
  };

  deactivateSupplier: RequestHandler<SupplierIdParams> = async (req, res) => {
    const userId = getCurrentUser(res).id;
    res.status(200).json(await this.supplierService.deactivateSupplier(userId, req.params.id));
  };
}
