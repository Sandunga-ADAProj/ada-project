import { InvoiceStatus, InvoiceType, normalizeInvoiceStatus } from "./enums.js";
import { DraftState, stateFromStatus } from "./state.js";

/**
 * Invoicing & Finance entities (com.invoicingsystem.domain)
 * Monetary values are stored in integer cents for exact decimal precision (NFR-2.5).
 */

export class InvoiceLine {
  constructor({ lineId = null, description, quantity = 1, unitPriceCents = 0, taxRate = 0 }) {
    this.lineId = lineId;
    this.description = description;
    this.quantity = Number(quantity) || 0;
    this.unitPriceCents = Math.round(Number(unitPriceCents) || 0);
    this.taxRate = Number(taxRate) || 0;
  }

  getLineTotal() {
    return Math.round(this.quantity * this.unitPriceCents);
  }

  getLineVat(defaultTaxRate = 0) {
    const rate = this.taxRate || defaultTaxRate || 0;
    return Math.round((this.getLineTotal() * rate) / 100);
  }
}

export class FinancialPeriod {
  constructor({ periodId, startDate = null, endDate = null, locked = false }) {
    this.periodId = periodId;
    this.startDate = startDate;
    this.endDate = endDate;
    this.locked = Boolean(locked);
  }

  lock() {
    this.locked = true;
  }

  isLocked() {
    return this.locked;
  }
}

export class AccountingExportPackage {
  constructor({ exportId, period, version = 1, format = "CSV", generatedAt = new Date().toISOString(), filePath = "" }) {
    this.exportId = exportId;
    this.period = period;
    this.version = Number(version) || 1;
    this.format = format;
    this.generatedAt = generatedAt;
    this.filePath = filePath;
  }
}

export class Invoice {
  constructor({
    invoiceId,
    invoiceNumber = null,
    customerId,
    subscriptionId = null,
    periodId = null,
    currency = "USD",
    type = InvoiceType.ONE_OFF,
    status = InvoiceStatus.DRAFT,
    issueDate = null,
    dueDate = null,
    billingCycleStart = null,
    billingCycleEnd = null,
    paymentMethod = "Bank transfer",
    taxRate = 0,
    lines = [],
    attachments = [],
    allocatedCents = 0
  }) {
    this.invoiceId = invoiceId;
    this.invoiceNumber = invoiceNumber || invoiceId;
    this.customerId = customerId;
    this.subscriptionId = subscriptionId;
    this.periodId = periodId;
    this.currency = currency;
    this.type = String(type || InvoiceType.ONE_OFF).toUpperCase();
    this.issueDate = issueDate;
    this.dueDate = dueDate;
    this.billingCycleStart = billingCycleStart;
    this.billingCycleEnd = billingCycleEnd;
    this.paymentMethod = paymentMethod;
    this.taxRate = Number(taxRate) || 0;
    this.lines = lines.map((l) => (l instanceof InvoiceLine ? l : new InvoiceLine(l)));
    this.attachments = Array.isArray(attachments) ? attachments : [];
    this.allocatedCents = Number(allocatedCents) || 0;

    this._setState(status ? stateFromStatus(status) : new DraftState());
    this.calculateTotals();
  }

  _setState(nextState) {
    this.state = nextState;
    this.status = nextState.getStatus();
  }

  calculateTotals() {
    let sub = 0;
    let vat = 0;
    for (const line of this.lines) {
      sub += line.getLineTotal();
      vat += line.getLineVat(this.taxRate);
    }
    this.subtotalCents = sub;
    this.vatAmountCents = vat;
    this.totalCents = sub + vat;
  }

  getStatus() {
    return this.state.getStatus();
  }

  changeStatus(newStatus) {
    const target = normalizeInvoiceStatus(newStatus);
    const next = this.state.nextState(target);
    if (!next) return false;
    this._setState(next);
    return true;
  }

  isEditable() {
    return this.state.isEditable();
  }

  isReminderEligible() {
    return this.state.isReminderEligible() && this.getOutstandingBalance() > 0;
  }

  getOutstandingBalance() {
    if (this.getStatus() === InvoiceStatus.PAID) return 0;
    return Math.max(0, this.totalCents - this.allocatedCents);
  }
}
