import type { RequestHandler } from 'express';
import type { SalesReportService } from '../../reports/salesReport.service';
import type { StockReportService } from '../../reports/stockReport.service';
import type { ReportPeriodQueryDto, SalesReportQueryDto, TopProductsQueryDto } from '../dto/report.dto';
import { getValidatedQuery } from '../middleware/validate';

export class ReportController {
  constructor(
    private readonly salesReportService: SalesReportService,
    private readonly stockReportService: StockReportService,
  ) {}

  getSalesReport: RequestHandler = async (_req, res) => {
    const query = getValidatedQuery<SalesReportQueryDto>(res);
    res.status(200).json(await this.salesReportService.getSalesReport(query));
  };

  getProfitReport: RequestHandler = async (_req, res) => {
    const query = getValidatedQuery<ReportPeriodQueryDto>(res);
    res.status(200).json(await this.salesReportService.getProfitReport(query));
  };

  getGstSummary: RequestHandler = async (_req, res) => {
    const query = getValidatedQuery<ReportPeriodQueryDto>(res);
    res.status(200).json(await this.salesReportService.getGstSummary(query));
  };

  getTopProducts: RequestHandler = async (_req, res) => {
    const query = getValidatedQuery<TopProductsQueryDto>(res);
    res.status(200).json(await this.salesReportService.getTopProducts(query));
  };

  getReorderReport: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.stockReportService.getReorderReport());
  };

  getDeadStockReport: RequestHandler = async (_req, res) => {
    res.status(200).json(await this.stockReportService.getDeadStockReport());
  };
}
