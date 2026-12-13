import { ExportArtifact, ExportFile, ExportService } from "../domain/export.js";

/**
 * Infrastructure Layer: Concrete Factory Method creators & products
 * Matches ClassDiagram.pu & ClassDiagram-Creational-FactoryMethod.pu
 */

export class CsvExportFile extends ExportFile {
  generate(data) {
    const periodId = data?.period?.periodId || "all";
    const header = "invoice_id,customer_id,type,status,currency,issue_date,due_date,subtotal_cents,vat_cents,total_cents";
    const rows = (data?.invoices || []).map((inv) => [
      inv.invoiceNumber || inv.invoiceId,
      inv.customerId,
      inv.type,
      inv.getStatus(),
      inv.currency,
      inv.issueDate || "",
      inv.dueDate || "",
      inv.subtotalCents,
      inv.vatAmountCents,
      inv.totalCents
    ].join(","));
    const content = [header, ...rows].join("\n");
    return new ExportArtifact({
      content,
      extension: "csv",
      mediaType: "text/csv; charset=utf-8",
      fileName: `sandunga-export-${periodId}.csv`
    });
  }
}

export class ZipExportFile extends ExportFile {
  generate(data) {
    const periodId = data?.period?.periodId || "all";
    const summaryCsv = new CsvExportFile().generate(data).content;
    const manifest = {
      periodId,
      generatedAt: new Date().toISOString(),
      invoiceCount: (data?.invoices || []).length,
      filters: data?.filters || {},
      files: [
        `summary-${periodId}.csv`,
        ...(data?.invoices || []).map((inv) => `invoices/${inv.invoiceNumber || inv.invoiceId}.pdf`)
      ]
    };
    return new ExportArtifact({
      content: JSON.stringify({ manifest, summaryCsv }, null, 2),
      extension: "zip",
      mediaType: "application/zip",
      fileName: `sandunga-package-${periodId}.zip`
    });
  }
}

export class CsvExportService extends ExportService {
  createExportFile() {
    return new CsvExportFile();
  }
}

export class ZipExportService extends ExportService {
  createExportFile() {
    return new ZipExportFile();
  }
}
