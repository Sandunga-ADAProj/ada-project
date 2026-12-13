/**
 * Creational Pattern: Factory Method (ExportService & ExportFile)
 * Matches ClassDiagram.pu & ClassDiagram-Creational-FactoryMethod.pu
 */

export class ExportData {
  constructor({ period, invoices = [], filters = {} }) {
    this.period = period;
    this.invoices = invoices;
    this.filters = filters;
  }
}

export class ExportArtifact {
  constructor({ content, extension, mediaType, fileName }) {
    this.content = content;
    this.extension = extension;
    this.mediaType = mediaType;
    this.fileName = fileName;
  }
}

export class ExportFile {
  generate(_data) {
    throw new Error("ExportFile.generate() must be implemented by concrete product");
  }
}

export class ExportService {
  export(data) {
    const file = this.createExportFile();
    return file.generate(data);
  }

  /**
   * Factory Method overridden by concrete services (CsvExportService, ZipExportService).
   */
  createExportFile() {
    throw new Error("ExportService.createExportFile() must be implemented by subclass");
  }
}
