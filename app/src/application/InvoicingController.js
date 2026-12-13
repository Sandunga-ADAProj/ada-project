import { DraftInvoiceBuilder } from "../domain/builder.js";
import { InvoiceStatus, InvoiceType } from "../domain/enums.js";
import { InvoiceLine } from "../domain/invoicing.js";
import { NotificationEvaluationContext } from "../domain/notifications.js";

/**
 * Application Layer: InvoicingController (com.invoicingsystem.application)
 * Acts as Director for DraftInvoiceBuilder and orchestrator for UC-13, UC-14, UC-15, UC-23.
 */
export class InvoicingController {
  constructor(repository, calendarService = null, notificationGateway = null) {
    this.repository = repository;
    this.calendarService = calendarService;
    this.notificationGateway = notificationGateway;
  }

  async executeRecurringBillingBatch(executionDate) {
    const subscriptions = await this.repository.findActiveSubscriptions();
    const created = [];
    for (const sub of subscriptions) {
      const customer = await this.repository.findCustomerById(sub.customerId);
      if (!customer) continue;
      const periodId = String(executionDate).slice(0, 7);
      const issueDate = this.calendarService
        ? this.calendarService.getNextWorkingDay(executionDate, customer.calendarRegion || "US")
        : executionDate;
      const builder = new DraftInvoiceBuilder();
      const draft = builder
        .withCustomer(customer)
        .withSubscription(sub)
        .withType(InvoiceType.RECURRING)
        .withPeriod(periodId)
        .withBillingCycle(executionDate, executionDate)
        .withDates(issueDate, executionDate)
        .addLine(new InvoiceLine({
          description: sub.plan?.name || "Recurring Subscription",
          quantity: 1,
          unitPriceCents: sub.priceCents
        }))
        .build();
      draft.changeStatus(InvoiceStatus.READY);
      await this.repository.saveInvoice(draft);
      created.push(draft);
    }
    return created;
  }

  async createAdHocInvoice(customerId, lines = [], options = {}) {
    const customer = await this.repository.findCustomerById(customerId);
    if (!customer) {
      throw new Error(`Customer not found: ${customerId}`);
    }
    const issueDate = options.issueDate || new Date().toISOString().slice(0, 10);
    const dueDate = options.dueDate || issueDate;
    const periodId = options.periodId || issueDate.slice(0, 7);
    const builder = new DraftInvoiceBuilder()
      .withCustomer(customer)
      .withType(options.type || InvoiceType.ONE_OFF)
      .withPeriod(periodId)
      .withDates(issueDate, dueDate)
      .withCurrency(options.currency || customer.currency || "USD")
      .withTaxRate(options.taxRate || 0);

    for (const l of lines) {
      builder.addLine(l instanceof InvoiceLine ? l : new InvoiceLine(l));
    }
    const draft = builder.build();
    if (options.readyToIssue) {
      draft.changeStatus(InvoiceStatus.READY);
    }
    await this.repository.saveInvoice(draft);
    return draft;
  }

  async issueAndSendInvoice(invoiceId) {
    const invoice = await this.repository.findInvoiceById(invoiceId);
    if (!invoice) {
      throw new Error(`Invoice not found: ${invoiceId}`);
    }
    const period = invoice.periodId ? await this.repository.findPeriodById(invoice.periodId) : null;
    if (period && period.isLocked()) {
      throw new Error(`Financial period ${period.periodId} is locked (UC-16/UC-17)`);
    }

    if (invoice.getStatus() === InvoiceStatus.DRAFT) {
      invoice.changeStatus(InvoiceStatus.READY);
    }
    if (invoice.getStatus() === InvoiceStatus.READY) {
      invoice.changeStatus(InvoiceStatus.ISSUED);
    }

    let sent = true;
    if (this.notificationGateway) {
      const customer = await this.repository.findCustomerById(invoice.customerId);
      const email = customer?.companyEmail || "billing@sandunga.io";
      sent = await this.notificationGateway.sendNotification(
        email,
        `Invoice ${invoice.invoiceNumber} issued`,
        `Total due: ${(invoice.totalCents / 100).toFixed(2)} ${invoice.currency}`
      );
    }
    if (sent && invoice.getStatus() === InvoiceStatus.ISSUED) {
      invoice.changeStatus(InvoiceStatus.SENT);
    }
    await this.repository.saveInvoice(invoice);
    return invoice;
  }

  async processScheduledReminders(evaluationDate) {
    const rules = await this.repository.findEnabledNotificationRules();
    const invoices = await this.repository.findAllInvoices();
    const triggered = [];

    for (const invoice of invoices) {
      if (!invoice.isReminderEligible()) continue;
      const customer = await this.repository.findCustomerById(invoice.customerId);
      if (!customer) continue;
      const context = new NotificationEvaluationContext({ customer, invoice, evaluationDate });

      for (const rule of rules) {
        if (rule.evaluate(context)) {
          if (this.notificationGateway && customer.companyEmail) {
            await this.notificationGateway.sendNotification(
              customer.companyEmail,
              `Payment reminder for ${invoice.invoiceNumber}`,
              `Outstanding balance: ${(invoice.getOutstandingBalance() / 100).toFixed(2)} ${invoice.currency}`
            );
          }
          triggered.push({ invoiceId: invoice.invoiceId, ruleId: rule.ruleId });
        }
      }
    }
    return triggered;
  }
}
