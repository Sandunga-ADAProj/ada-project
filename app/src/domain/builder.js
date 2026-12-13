import { InvoiceStatus, InvoiceType } from "./enums.js";
import { Invoice, InvoiceLine } from "./invoicing.js";

/**
 * Creational Pattern: Builder (InvoiceBuilder & DraftInvoiceBuilder)
 * Matches ClassDiagram.pu & ClassDiagram-Creational-Builder.pu
 */

export class InvoiceBuilder {
  withCustomer(_customer) { throw new Error("Not implemented"); }
  withType(_type) { throw new Error("Not implemented"); }
  withPeriod(_period) { throw new Error("Not implemented"); }
  withSubscription(_subscription) { throw new Error("Not implemented"); }
  withBillingCycle(_startDate, _endDate) { throw new Error("Not implemented"); }
  withDates(_issueDate, _dueDate) { throw new Error("Not implemented"); }
  withCurrency(_currency) { throw new Error("Not implemented"); }
  withTaxRate(_taxRate) { throw new Error("Not implemented"); }
  addLine(_line) { throw new Error("Not implemented"); }
  build() { throw new Error("Not implemented"); }
}

export class DraftInvoiceBuilder extends InvoiceBuilder {
  constructor() {
    super();
    this.reset();
  }

  reset() {
    this._invoiceId = `INV-DRAFT-${Date.now()}`;
    this._customerId = null;
    this._subscriptionId = null;
    this._periodId = null;
    this._type = InvoiceType.ONE_OFF;
    this._currency = "USD";
    this._taxRate = 0;
    this._issueDate = null;
    this._dueDate = null;
    this._billingCycleStart = null;
    this._billingCycleEnd = null;
    this._lines = [];
    return this;
  }

  withInvoiceId(id) {
    this._invoiceId = id;
    return this;
  }

  withCustomer(customer) {
    this._customerId = typeof customer === "string" ? customer : customer?.customerId;
    if (customer && typeof customer === "object" && customer.currency) {
      this._currency = customer.currency;
    }
    return this;
  }

  withType(type) {
    this._type = type;
    return this;
  }

  withPeriod(period) {
    this._periodId = typeof period === "string" ? period : period?.periodId;
    return this;
  }

  withSubscription(subscription) {
    this._subscriptionId = typeof subscription === "string" ? subscription : subscription?.subscriptionId;
    return this;
  }

  withBillingCycle(startDate, endDate) {
    this._billingCycleStart = startDate;
    this._billingCycleEnd = endDate;
    return this;
  }

  withDates(issueDate, dueDate) {
    this._issueDate = issueDate;
    this._dueDate = dueDate;
    return this;
  }

  withCurrency(currency) {
    this._currency = currency;
    return this;
  }

  withTaxRate(taxRate) {
    this._taxRate = Number(taxRate) || 0;
    return this;
  }

  addLine(line) {
    this._lines.push(line instanceof InvoiceLine ? line : new InvoiceLine(line));
    return this;
  }

  build() {
    if (!this._customerId) {
      throw new Error("DraftInvoiceBuilder requires a customer");
    }
    const invoice = new Invoice({
      invoiceId: this._invoiceId,
      invoiceNumber: null,
      customerId: this._customerId,
      subscriptionId: this._subscriptionId,
      periodId: this._periodId,
      currency: this._currency,
      type: this._type,
      status: InvoiceStatus.DRAFT,
      issueDate: this._issueDate,
      dueDate: this._dueDate,
      billingCycleStart: this._billingCycleStart,
      billingCycleEnd: this._billingCycleEnd,
      taxRate: this._taxRate,
      lines: this._lines.slice()
    });
    this.reset();
    return invoice;
  }
}
