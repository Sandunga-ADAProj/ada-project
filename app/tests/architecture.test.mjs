import assert from "node:assert/strict";
import test from "node:test";

import { AccessController } from "../src/application/AccessController.js";
import { AccountingExportController } from "../src/application/AccountingExportController.js";
import { CustomerController } from "../src/application/CustomerController.js";
import { FinancialPeriodController } from "../src/application/FinancialPeriodController.js";
import { InvoicingController } from "../src/application/InvoicingController.js";
import { ReconciliationController } from "../src/application/ReconciliationController.js";
import { SubscriptionController } from "../src/application/SubscriptionController.js";

import { AccessRole, User } from "../src/domain/access.js";
import { DraftInvoiceBuilder } from "../src/domain/builder.js";
import { BillingPlan, Contact } from "../src/domain/crm.js";
import { AccountStanding, CustomerStatus, InvoiceStatus, InvoiceType } from "../src/domain/enums.js";
import { FinancialPeriod, InvoiceLine } from "../src/domain/invoicing.js";
import {
  AccountStandingCondition,
  NotificationEvaluationContext,
  NotificationRule,
  OutstandingBalanceCondition,
  OverdueCondition
} from "../src/domain/notifications.js";
import { BankTransaction } from "../src/domain/reconciliation.js";

import { BankingApiAdapter, RegionalCalendarAdapter, SmtpNotificationAdapter } from "../src/infrastructure/adapters.js";
import {
  AuditLoggingNotificationDecorator,
  PortalAlertNotificationDecorator,
  SmsNotificationDecorator
} from "../src/infrastructure/decorators.js";
import { CsvExportService, ZipExportService } from "../src/infrastructure/exporters.js";

function createInMemoryRepo() {
  const customers = new Map();
  const contacts = new Map();
  const subscriptions = new Map();
  const invoices = new Map();
  const periods = new Map();
  const bankTx = new Map();
  const allocations = [];
  const exports = [];
  const audits = [];
  const rules = [];
  const users = new Map([
    ["alex.morgan@sandunga.io", new User({
      userId: "u2",
      name: "Alex Morgan",
      email: "alex.morgan@sandunga.io",
      active: true,
      assignedRoles: [new AccessRole({ roleId: "admin", name: "Administrator", permissions: ["export", "override"] })]
    })]
  ]);

  return {
    audits,
    allocations,
    exports,
    rules,
    async logAudit(actor, key, action) { audits.push({ actor, key, action }); },
    async findUserByEmail(email) { return users.get(email) || null; },
    async saveUserRole() {},
    async findCustomerById(id) { return customers.get(id) || null; },
    async saveCustomer(c) { customers.set(c.customerId, c); },
    async saveContact(ct) { contacts.set(ct.contactId, ct); },
    async findSubscriptionById(id) { return subscriptions.get(id) || null; },
    async findActiveSubscriptions() { return [...subscriptions.values()].filter((s) => s.active); },
    async saveSubscription(s) { subscriptions.set(s.subscriptionId, s); },
    async findPeriodById(id) { return periods.get(id) || null; },
    async savePeriod(p) { periods.set(p.periodId, p); },
    async findInvoiceById(id) {
      return invoices.get(id) || [...invoices.values()].find((i) => i.invoiceNumber === id) || null;
    },
    async findAllInvoices() { return [...invoices.values()]; },
    async findInvoicesByPeriod(pid) { return [...invoices.values()].filter((i) => i.periodId === pid); },
    async saveInvoice(inv) { invoices.set(inv.invoiceId, inv); },
    async findBankTransactionById(id) { return bankTx.get(id) || null; },
    async saveBankTransaction(tx) { bankTx.set(tx.txId, tx); },
    async savePaymentAllocation(a) { allocations.push(a); },
    async findEnabledNotificationRules() { return rules.filter((r) => r.enabled); },
    async saveExportPackage(pkg) { exports.push(pkg); }
  };
}

test("Builder + State patterns: DraftInvoiceBuilder and InvoiceState lifecycle", () => {
  const builder = new DraftInvoiceBuilder();
  const inv = builder
    .withInvoiceId("INV-TEST-1")
    .withCustomer("CUST-8942")
    .withType(InvoiceType.ONE_OFF)
    .withPeriod("2026-12")
    .withDates("2026-12-12", "2026-12-31")
    .withCurrency("EUR")
    .withTaxRate(21)
    .addLine(new InvoiceLine({ description: "Consulting", quantity: 2, unitPriceCents: 50000 }))
    .build();

  assert.equal(inv.getStatus(), InvoiceStatus.DRAFT);
  assert.equal(inv.isEditable(), true);
  assert.equal(inv.subtotalCents, 100000);
  assert.equal(inv.vatAmountCents, 21000);
  assert.equal(inv.totalCents, 121000);

  // Invalid jump: DRAFT -> PAID should fail
  assert.equal(inv.changeStatus(InvoiceStatus.PAID), false);
  // Valid transitions: DRAFT -> READY -> ISSUED -> SENT -> PARTIALLY_RECONCILED -> PAID
  assert.equal(inv.changeStatus(InvoiceStatus.READY), true);
  assert.equal(inv.changeStatus(InvoiceStatus.ISSUED), true);
  assert.equal(inv.isEditable(), false);
  assert.equal(inv.changeStatus(InvoiceStatus.SENT), true);
  assert.equal(inv.isReminderEligible(), true);
  assert.equal(inv.changeStatus(InvoiceStatus.PARTIALLY_RECONCILED), true);
  assert.equal(inv.changeStatus(InvoiceStatus.PAID), true);
  assert.equal(inv.isReminderEligible(), false);
  assert.equal(inv.changeStatus(InvoiceStatus.DRAFT), false);
});

test("Strategy pattern: NotificationRule evaluates Overdue, Balance, and Standing conditions", () => {
  const inv = new DraftInvoiceBuilder()
    .withInvoiceId("INV-OD-1")
    .withCustomer("CUST-1")
    .withDates("2026-11-01", "2026-11-15")
    .addLine({ description: "Plan", quantity: 1, unitPriceCents: 200000 })
    .build();
  inv.changeStatus(InvoiceStatus.READY);
  inv.changeStatus(InvoiceStatus.ISSUED);
  inv.changeStatus(InvoiceStatus.SENT);

  const customer = {
    currency: "USD",
    getOutstandingBalance: () => 200000,
    getStanding: () => AccountStanding.OVERDUE
  };
  const ctx = new NotificationEvaluationContext({ customer, invoice: inv, evaluationDate: "2026-12-12" });

  const overdueRule = new NotificationRule({
    ruleId: "R1",
    triggerType: "OVERDUE",
    enabled: true,
    condition: new OverdueCondition(15)
  });
  assert.equal(overdueRule.evaluate(ctx), true);

  const balanceRule = new NotificationRule({
    ruleId: "R2",
    triggerType: "OUTSTANDING_BALANCE",
    enabled: true,
    condition: new OutstandingBalanceCondition(150000, "USD")
  });
  assert.equal(balanceRule.evaluate(ctx), true);

  const standingRule = new NotificationRule({
    ruleId: "R3",
    triggerType: "ACCOUNT_STANDING",
    enabled: true,
    condition: new AccountStandingCondition(AccountStanding.OVERDUE)
  });
  assert.equal(standingRule.evaluate(ctx), true);
});

test("Adapter + Decorator + Controllers + Factory Method end-to-end", async () => {
  const repo = createInMemoryRepo();
  const portalAlerts = [];
  const smsSent = [];
  const auditEvents = [];

  const smtp = new SmtpNotificationAdapter();
  const notifier = new AuditLoggingNotificationDecorator(
    new PortalAlertNotificationDecorator(
      new SmsNotificationDecorator(smtp, async (m) => smsSent.push(m)),
      portalAlerts
    ),
    async (e) => auditEvents.push(e)
  );

  const accessCtrl = new AccessController(repo);
  assert.equal(await accessCtrl.authenticate("alex.morgan@sandunga.io", "Sandunga#2026"), true);
  assert.equal(await accessCtrl.authenticate("alex.morgan@sandunga.io", "wrong"), false);

  const customerCtrl = new CustomerController(repo, notifier);
  const customer = await customerCtrl.registerCustomer("Acme Inc.", "US-999", "ap@acme.test");
  assert.equal(customer.status, CustomerStatus.ACTIVE);
  assert.equal(smtp.sentMessages.length, 1);
  assert.equal(smsSent.length, 1);
  assert.equal(portalAlerts.length, 1);
  assert.equal(auditEvents.length, 1);

  const contact = new Contact({ contactId: "C-1", customerId: customer.customerId, name: "Jane", email: "jane@acme.test" });
  contact.anonymize();
  assert.equal(contact.active, false);

  const subCtrl = new SubscriptionController(repo);
  const plan = new BillingPlan({ planId: "PLAN-1", name: "Enterprise", basePriceCents: 185000 });
  const sub = await subCtrl.createSubscription(customer.customerId, plan, "2026-12-01");
  assert.equal(sub.active, true);

  const calendar = new RegionalCalendarAdapter();
  assert.equal(calendar.isWorkingDay("2026-12-12", "US"), false); // Saturday
  assert.equal(calendar.getNextWorkingDay("2026-12-12", "US"), "2026-12-14"); // Monday

  const invCtrl = new InvoicingController(repo, calendar, notifier);
  const inv = await invCtrl.createAdHocInvoice(customer.customerId, [{ description: "Setup", quantity: 1, unitPriceCents: 50000 }]);
  await invCtrl.issueAndSendInvoice(inv.invoiceId);
  assert.equal(inv.getStatus(), InvoiceStatus.SENT);

  const reconCtrl = new ReconciliationController(repo, new BankingApiAdapter());
  const tx = new BankTransaction({ txId: "TX-1", reference: inv.invoiceNumber, amountCents: 50000, valueDate: "2026-12-13" });
  await repo.saveBankTransaction(tx);
  const alloc = await reconCtrl.resolveUnmatchedTransaction("TX-1", inv.invoiceId);
  assert.equal(alloc.amountCents, 50000);
  assert.equal(inv.getStatus(), InvoiceStatus.PAID);

  const periodCtrl = new FinancialPeriodController(repo);
  const period = new FinancialPeriod({ periodId: "2026-12" });
  await repo.savePeriod(period);
  assert.equal(await periodCtrl.lockPeriod("2026-12"), true);
  assert.equal((await repo.findPeriodById("2026-12")).isLocked(), true);

  const exportCtrl = new AccountingExportController(repo, {
    CSV: new CsvExportService(),
    ZIP: new ZipExportService()
  });
  const actor = await repo.findUserByEmail("alex.morgan@sandunga.io");
  const csvRes = await exportCtrl.exportAccountingPackage(actor, period, "CSV");
  const zipRes = await exportCtrl.exportAccountingPackage(actor, period, "ZIP");
  assert.equal(csvRes.artifact.extension, "csv");
  assert.equal(zipRes.artifact.extension, "zip");
  assert.ok(csvRes.artifact.content.includes(inv.invoiceId));
});
