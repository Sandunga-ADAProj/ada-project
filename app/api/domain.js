import { AccessController } from "../src/application/AccessController.js";
import { AccountingExportController } from "../src/application/AccountingExportController.js";
import { CustomerController } from "../src/application/CustomerController.js";
import { FinancialPeriodController } from "../src/application/FinancialPeriodController.js";
import { InvoicingController } from "../src/application/InvoicingController.js";
import { ReconciliationController } from "../src/application/ReconciliationController.js";
import { SubscriptionController } from "../src/application/SubscriptionController.js";
import { AccessRole, User } from "../src/domain/access.js";
import { BillingPlan } from "../src/domain/crm.js";
import { FinancialPeriod } from "../src/domain/invoicing.js";
import {
  BankingApiAdapter,
  RegionalCalendarAdapter,
  SmtpNotificationAdapter
} from "../src/infrastructure/adapters.js";
import {
  AuditLoggingNotificationDecorator,
  PortalAlertNotificationDecorator,
  SmsNotificationDecorator
} from "../src/infrastructure/decorators.js";
import { CsvExportService, ZipExportService } from "../src/infrastructure/exporters.js";
import { NeonRepository } from "../src/infrastructure/persistence/NeonRepository.js";
import { ensureSchema, getSql, readJsonBody } from "./_db.js";

/**
 * Presentation / REST Bridge for Application Controllers (com.invoicingsystem.presentation)
 */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const sql = getSql();
  if (!sql) {
    return res.status(503).json({ ok: false, error: "DATABASE_URL is not configured" });
  }

  try {
    await ensureSchema(sql);
    const repo = new NeonRepository(sql);
    const body = await readJsonBody(req);
    const action = req.query?.action || body.action;

    // Compose outbound ports with Adapters + Decorators
    const portalAlerts = [];
    let notifier = new SmtpNotificationAdapter();
    if (body.smsEnabled) notifier = new SmsNotificationDecorator(notifier);
    if (body.portalAlert !== false) notifier = new PortalAlertNotificationDecorator(notifier, portalAlerts);
    notifier = new AuditLoggingNotificationDecorator(notifier, (evt) =>
      repo.logAudit(body.actorRole || "system", `notification:${evt.email}`, evt.sent ? "SENT" : "FAILED")
    );

    const calendarService = new RegionalCalendarAdapter();
    const bankingGateway = new BankingApiAdapter();
    const exporters = { CSV: new CsvExportService(), ZIP: new ZipExportService() };

    const accessCtrl = new AccessController(repo);
    const customerCtrl = new CustomerController(repo, notifier);
    const subCtrl = new SubscriptionController(repo);
    const invCtrl = new InvoicingController(repo, calendarService, notifier);
    const periodCtrl = new FinancialPeriodController(repo);
    const exportCtrl = new AccountingExportController(repo, exporters);
    const reconCtrl = new ReconciliationController(repo, bankingGateway);

    switch (action) {
      case "authenticate": {
        const valid = await accessCtrl.authenticate(body.email, body.password);
        return res.status(200).json({ ok: true, authenticated: valid });
      }
      case "registerCustomer": {
        const customer = await customerCtrl.registerCustomer(body.legalName, body.taxId, body.email, body);
        return res.status(200).json({ ok: true, customer });
      }
      case "createSubscription": {
        const plan = new BillingPlan({
          planId: body.planId || "PLAN-STD-001",
          name: body.planName || "Standard / Growth",
          basePriceCents: body.priceCents || 49900
        });
        const sub = await subCtrl.createSubscription(body.customerId, plan, body.startDate, body);
        return res.status(200).json({ ok: true, subscription: sub });
      }
      case "createAdHocInvoice": {
        const inv = await invCtrl.createAdHocInvoice(body.customerId, body.lines || [], body);
        return res.status(200).json({ ok: true, invoice: inv });
      }
      case "issueAndSendInvoice": {
        const inv = await invCtrl.issueAndSendInvoice(body.invoiceId);
        return res.status(200).json({ ok: true, invoice: inv, portalAlerts });
      }
      case "lockPeriod": {
        const locked = await periodCtrl.lockPeriod(body.periodId);
        return res.status(200).json({ ok: true, locked });
      }
      case "exportAccountingPackage": {
        const actor = new User({
          userId: body.actorId || "u2",
          email: body.actorEmail || "alex.morgan@sandunga.io",
          assignedRoles: [new AccessRole({ roleId: "admin", name: "Admin", permissions: ["export"] })]
        });
        const period = new FinancialPeriod({ periodId: body.periodId || "2026-12" });
        const result = await exportCtrl.exportAccountingPackage(actor, period, body.format || "CSV", body.filters || {});
        return res.status(200).json({ ok: true, ...result });
      }
      case "resolveUnmatchedTransaction": {
        const allocation = await reconCtrl.resolveUnmatchedTransaction(body.txId, body.invoiceNumber);
        return res.status(200).json({ ok: true, allocation });
      }
      default:
        return res.status(400).json({ ok: false, error: `Unknown action: ${action}` });
    }
  } catch (err) {
    console.error("Domain API error:", err);
    return res.status(400).json({ ok: false, error: err.message });
  }
}
