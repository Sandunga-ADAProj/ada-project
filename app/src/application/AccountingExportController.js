import { ExportData } from "../domain/export.js";
import { AccountingExportPackage } from "../domain/invoicing.js";

/**
 * Application Layer: AccountingExportController (com.invoicingsystem.application)
 * Delegates file generation to ExportService (Factory Method).
 */
export class AccountingExportController {
  constructor(repository, exporters = {}) {
    this.repository = repository;
    this.exporters = exporters;
  }

  async exportAccountingPackage(actor, period, format = "CSV", filters = {}) {
    if (actor && !actor.hasPermission("export")) {
      throw new Error("Permission denied: actor cannot export accounting packages");
    }
    const key = String(format).toUpperCase();
    const service = this.exporters[key];
    if (!service) {
      throw new Error(`Unsupported export format: ${format}`);
    }

    const invoices = await this.repository.findInvoicesByPeriod(period.periodId);
    const artifact = service.export(new ExportData({ period, invoices, filters }));
    const pkg = new AccountingExportPackage({
      exportId: `EXP-${Date.now()}`,
      period,
      version: 1,
      format: key,
      filePath: artifact.fileName
    });
    await this.repository.saveExportPackage(pkg);
    return { package: pkg, artifact };
  }
}
