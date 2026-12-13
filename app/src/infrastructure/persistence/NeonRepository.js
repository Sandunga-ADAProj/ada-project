import { AccessRole, User } from "../../domain/access.js";
import { BillingPlan, Contact, Customer, Subscription } from "../../domain/crm.js";
import { normalizeInvoiceStatus } from "../../domain/enums.js";
import { FinancialPeriod, Invoice, InvoiceLine } from "../../domain/invoicing.js";
import {
  AccountStandingCondition,
  NotificationRule,
  OutstandingBalanceCondition,
  OverdueCondition
} from "../../domain/notifications.js";
import { BankTransaction } from "../../domain/reconciliation.js";

/**
 * Infrastructure Layer: NeonRepository
 * Persists Domain entities into normalized Neon PostgreSQL tables.
 */
export class NeonRepository {
  constructor(sql) {
    this.sql = sql;
  }

  async logAudit(actorRole, keyName, action) {
    await this.sql`
      INSERT INTO sandunga_audit_log (actor_role, key_name, action)
      VALUES (${actorRole}, ${keyName}, ${action})
    `;
  }

  async findUserByEmail(email) {
    const rows = await this.sql`SELECT * FROM users WHERE email = ${email} LIMIT 1`;
    if (!rows.length) return null;
    const u = rows[0];
    const roleRows = u.role_id
      ? await this.sql`SELECT * FROM access_roles WHERE role_id = ${u.role_id} LIMIT 1`
      : [];
    const roles = roleRows.map((r) => new AccessRole({
      roleId: r.role_id,
      name: r.name,
      permissions: Array.isArray(r.permissions) ? r.permissions : []
    }));
    return new User({
      userId: u.user_id,
      name: u.name,
      email: u.email,
      title: u.title,
      active: u.active,
      assignedRoles: roles
    });
  }

  async saveUserRole(userId, roleId) {
    await this.sql`UPDATE users SET role_id = ${roleId} WHERE user_id = ${userId}`;
  }

  async findCustomerById(customerId) {
    const rows = await this.sql`SELECT * FROM customers WHERE customer_id = ${customerId} LIMIT 1`;
    if (!rows.length) return null;
    const r = rows[0];
    return new Customer({
      customerId: r.customer_id,
      name: r.name,
      tradingName: r.trading_name,
      legalName: r.legal_name,
      taxId: r.tax_id,
      taxVerified: r.tax_verified,
      companyEmail: r.company_email,
      address: r.address,
      city: r.city,
      country: r.country,
      currency: r.currency,
      sector: r.sector,
      tags: Array.isArray(r.tags) ? r.tags : [],
      status: r.status,
      standing: r.standing,
      ownerUserId: r.owner_user_id,
      calendarRegion: r.calendar_region,
      balanceCents: r.balance_cents
    });
  }

  async saveCustomer(c) {
    const tagsJson = JSON.stringify(c.tags || []);
    await this.sql`
      INSERT INTO customers (
        customer_id, name, trading_name, legal_name, tax_id, tax_verified,
        company_email, address, city, country, currency, sector, tags,
        status, standing, owner_user_id, calendar_region, balance_cents, updated_at
      ) VALUES (
        ${c.customerId}, ${c.name}, ${c.tradingName}, ${c.legalName}, ${c.taxId}, ${c.taxVerified},
        ${c.companyEmail}, ${c.address}, ${c.city}, ${c.country}, ${c.currency}, ${c.sector}, ${tagsJson}::jsonb,
        ${c.status}, ${c.standing}, ${c.ownerUserId}, ${c.calendarRegion}, ${c.balanceCents}, NOW()
      )
      ON CONFLICT (customer_id) DO UPDATE SET
        name = EXCLUDED.name,
        trading_name = EXCLUDED.trading_name,
        legal_name = EXCLUDED.legal_name,
        tax_id = EXCLUDED.tax_id,
        tax_verified = EXCLUDED.tax_verified,
        company_email = EXCLUDED.company_email,
        address = EXCLUDED.address,
        city = EXCLUDED.city,
        country = EXCLUDED.country,
        currency = EXCLUDED.currency,
        sector = EXCLUDED.sector,
        tags = EXCLUDED.tags,
        status = EXCLUDED.status,
        standing = EXCLUDED.standing,
        owner_user_id = EXCLUDED.owner_user_id,
        calendar_region = EXCLUDED.calendar_region,
        balance_cents = EXCLUDED.balance_cents,
        updated_at = NOW()
    `;
  }

  async saveContact(ct) {
    await this.sql`
      INSERT INTO contacts (
        contact_id, customer_id, name, email, phone, role_label, title,
        is_billing_contact, active, consent
      ) VALUES (
        ${ct.contactId}, ${ct.customerId}, ${ct.name}, ${ct.email}, ${ct.phone},
        ${ct.roleLabel}, ${ct.title}, ${ct.isBillingContact}, ${ct.active}, ${ct.consent}
      )
      ON CONFLICT (contact_id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        phone = EXCLUDED.phone,
        role_label = EXCLUDED.role_label,
        title = EXCLUDED.title,
        is_billing_contact = EXCLUDED.is_billing_contact,
        active = EXCLUDED.active,
        consent = EXCLUDED.consent
    `;
  }

  async findSubscriptionById(subscriptionId) {
    const rows = await this.sql`SELECT * FROM subscriptions WHERE subscription_id = ${subscriptionId} LIMIT 1`;
    if (!rows.length) return null;
    const s = rows[0];
    return new Subscription({
      subscriptionId: s.subscription_id,
      customerId: s.customer_id,
      plan: s.plan_id ? new BillingPlan({ planId: s.plan_id, name: s.plan_id, basePriceCents: s.price_cents }) : null,
      startDate: s.start_date,
      billingAnchorDay: s.billing_anchor_day,
      paymentTermsDays: s.payment_terms_days,
      priceCents: s.price_cents,
      active: s.active
    });
  }

  async findActiveSubscriptions() {
    const rows = await this.sql`SELECT * FROM subscriptions WHERE active = TRUE`;
    return rows.map((s) => new Subscription({
      subscriptionId: s.subscription_id,
      customerId: s.customer_id,
      plan: s.plan_id ? new BillingPlan({ planId: s.plan_id, name: s.plan_id, basePriceCents: s.price_cents }) : null,
      startDate: s.start_date,
      billingAnchorDay: s.billing_anchor_day,
      paymentTermsDays: s.payment_terms_days,
      priceCents: s.price_cents,
      active: s.active
    }));
  }

  async saveSubscription(sub) {
    const planId = sub.plan?.planId || null;
    await this.sql`
      INSERT INTO subscriptions (
        subscription_id, customer_id, plan_id, start_date,
        billing_anchor_day, payment_terms_days, price_cents, active
      ) VALUES (
        ${sub.subscriptionId}, ${sub.customerId}, ${planId}, ${sub.startDate},
        ${sub.billingAnchorDay}, ${sub.paymentTermsDays}, ${sub.priceCents}, ${sub.active}
      )
      ON CONFLICT (subscription_id) DO UPDATE SET
        plan_id = EXCLUDED.plan_id,
        start_date = EXCLUDED.start_date,
        billing_anchor_day = EXCLUDED.billing_anchor_day,
        payment_terms_days = EXCLUDED.payment_terms_days,
        price_cents = EXCLUDED.price_cents,
        active = EXCLUDED.active
    `;
  }

  async findPeriodById(periodId) {
    const rows = await this.sql`SELECT * FROM financial_periods WHERE period_id = ${periodId} LIMIT 1`;
    if (!rows.length) return null;
    const p = rows[0];
    return new FinancialPeriod({
      periodId: p.period_id,
      startDate: p.start_date,
      endDate: p.end_date,
      locked: p.locked
    });
  }

  async savePeriod(period) {
    await this.sql`
      INSERT INTO financial_periods (period_id, start_date, end_date, locked)
      VALUES (${period.periodId}, ${period.startDate}, ${period.endDate}, ${period.locked})
      ON CONFLICT (period_id) DO UPDATE SET
        start_date = COALESCE(EXCLUDED.start_date, financial_periods.start_date),
        end_date = COALESCE(EXCLUDED.end_date, financial_periods.end_date),
        locked = EXCLUDED.locked
    `;
  }

  async findInvoiceById(invoiceId) {
    const rows = await this.sql`
      SELECT * FROM invoices WHERE invoice_id = ${invoiceId} OR invoice_number = ${invoiceId} LIMIT 1
    `;
    if (!rows.length) return null;
    const r = rows[0];
    const lineRows = await this.sql`SELECT * FROM invoice_lines WHERE invoice_id = ${r.invoice_id} ORDER BY line_id ASC`;
    return new Invoice({
      invoiceId: r.invoice_id,
      invoiceNumber: r.invoice_number,
      customerId: r.customer_id,
      subscriptionId: r.subscription_id,
      periodId: r.period_id,
      currency: r.currency,
      type: r.type,
      status: r.status,
      issueDate: r.issue_date,
      dueDate: r.due_date,
      billingCycleStart: r.billing_cycle_start,
      billingCycleEnd: r.billing_cycle_end,
      paymentMethod: r.payment_method,
      taxRate: Number(r.tax_rate) || 0,
      allocatedCents: r.allocated_cents,
      attachments: Array.isArray(r.attachments) ? r.attachments : [],
      lines: lineRows.map((l) => new InvoiceLine({
        lineId: l.line_id,
        description: l.description,
        quantity: Number(l.quantity),
        unitPriceCents: l.unit_price_cents,
        taxRate: Number(l.tax_rate)
      }))
    });
  }

  async findAllInvoices() {
    const rows = await this.sql`SELECT * FROM invoices ORDER BY issue_date DESC`;
    const result = [];
    for (const r of rows) {
      result.push(await this.findInvoiceById(r.invoice_id));
    }
    return result;
  }

  async findInvoicesByPeriod(periodId) {
    const rows = await this.sql`SELECT invoice_id FROM invoices WHERE period_id = ${periodId}`;
    const result = [];
    for (const r of rows) {
      result.push(await this.findInvoiceById(r.invoice_id));
    }
    return result;
  }

  async saveInvoice(inv) {
    inv.calculateTotals();
    const attachJson = JSON.stringify(inv.attachments || []);
    await this.sql`
      INSERT INTO invoices (
        invoice_id, invoice_number, customer_id, subscription_id, period_id,
        currency, type, status, issue_date, due_date, billing_cycle_start,
        billing_cycle_end, payment_method, tax_rate, subtotal_cents,
        vat_amount_cents, total_cents, allocated_cents, attachments, updated_at
      ) VALUES (
        ${inv.invoiceId}, ${inv.invoiceNumber || inv.invoiceId}, ${inv.customerId},
        ${inv.subscriptionId}, ${inv.periodId}, ${inv.currency}, ${inv.type},
        ${inv.getStatus()}, ${inv.issueDate}, ${inv.dueDate}, ${inv.billingCycleStart},
        ${inv.billingCycleEnd}, ${inv.paymentMethod}, ${inv.taxRate}, ${inv.subtotalCents},
        ${inv.vatAmountCents}, ${inv.totalCents}, ${inv.allocatedCents}, ${attachJson}::jsonb, NOW()
      )
      ON CONFLICT (invoice_id) DO UPDATE SET
        invoice_number = EXCLUDED.invoice_number,
        status = EXCLUDED.status,
        issue_date = EXCLUDED.issue_date,
        due_date = EXCLUDED.due_date,
        subtotal_cents = EXCLUDED.subtotal_cents,
        vat_amount_cents = EXCLUDED.vat_amount_cents,
        total_cents = EXCLUDED.total_cents,
        allocated_cents = EXCLUDED.allocated_cents,
        updated_at = NOW()
    `;
    if (inv.lines && inv.lines.length > 0) {
      await this.sql`DELETE FROM invoice_lines WHERE invoice_id = ${inv.invoiceId}`;
      for (const l of inv.lines) {
        await this.sql`
          INSERT INTO invoice_lines (invoice_id, description, quantity, unit_price_cents, tax_rate)
          VALUES (${inv.invoiceId}, ${l.description}, ${l.quantity}, ${l.unitPriceCents}, ${l.taxRate})
        `;
      }
    }
  }

  async findBankTransactionById(txId) {
    const rows = await this.sql`SELECT * FROM bank_transactions WHERE tx_id = ${txId} LIMIT 1`;
    if (!rows.length) return null;
    const t = rows[0];
    return new BankTransaction({
      txId: t.tx_id,
      reference: t.reference,
      amountCents: t.amount_cents,
      valueDate: t.value_date,
      reconciled: t.reconciled
    });
  }

  async saveBankTransaction(tx) {
    await this.sql`
      INSERT INTO bank_transactions (tx_id, reference, amount_cents, value_date, reconciled)
      VALUES (${tx.txId}, ${tx.reference}, ${tx.amountCents}, ${tx.valueDate}, ${tx.reconciled})
      ON CONFLICT (tx_id) DO UPDATE SET
        reconciled = EXCLUDED.reconciled
    `;
  }

  async savePaymentAllocation(alloc) {
    await this.sql`
      INSERT INTO payment_allocations (allocation_id, tx_id, invoice_id, amount_cents, allocation_date)
      VALUES (${alloc.allocationId}, ${alloc.txId}, ${alloc.invoiceId}, ${alloc.amountCents}, ${alloc.allocationDate})
      ON CONFLICT (allocation_id) DO NOTHING
    `;
  }

  async findEnabledNotificationRules() {
    const rows = await this.sql`SELECT * FROM notification_rules WHERE enabled = TRUE`;
    return rows.map((r) => {
      let condition = null;
      if (r.trigger_type === "OVERDUE") {
        condition = new OverdueCondition(r.delay_days);
      } else if (r.trigger_type === "OUTSTANDING_BALANCE") {
        condition = new OutstandingBalanceCondition(r.threshold_amount_cents || 0, r.threshold_currency || "USD");
      } else if (r.trigger_type === "ACCOUNT_STANDING") {
        condition = new AccountStandingCondition(r.target_account_standing || "OVERDUE");
      }
      return new NotificationRule({
        ruleId: r.rule_id,
        triggerType: r.trigger_type,
        delayDays: r.delay_days,
        overdueIntervalDays: r.overdue_interval_days,
        enabled: r.enabled,
        condition
      });
    });
  }

  async saveExportPackage(pkg) {
    await this.sql`
      INSERT INTO accounting_export_packages (export_id, period_id, version, format, generated_at, file_path)
      VALUES (${pkg.exportId}, ${pkg.period?.periodId || ""}, ${pkg.version}, ${pkg.format}, ${pkg.generatedAt}, ${pkg.filePath})
      ON CONFLICT (export_id) DO NOTHING
    `;
  }

  /**
   * Synchronizes UI shared-state overlays into normalized relational tables
   * so both the 31 prototype screens and the relational schema stay consistent.
   */
  async syncOverlayToRelational(key, value) {
    if (!key || value == null) return;
    try {
      if (key === "customers" && Array.isArray(value)) {
        for (const c of value) {
          if (!c?.id) continue;
          await this.saveCustomer(new Customer({
            customerId: c.id,
            name: c.name,
            tradingName: c.trading,
            legalName: c.legal || c.name,
            taxId: c.taxId || "",
            taxVerified: Boolean(c.taxVerified),
            address: c.address || "",
            city: c.city || "",
            country: c.country || "United States",
            currency: c.currency || "USD",
            sector: c.sector || "",
            tags: c.tags || [],
            status: c.status || "ACTIVE",
            standing: c.standing || "UP_TO_DATE",
            ownerUserId: c.owner || null,
            calendarRegion: c.calendar || "US",
            balanceCents: c.balance || 0
          }));
        }
      } else if (key === "invoices" && Array.isArray(value)) {
        for (const i of value) {
          if (!i?.id || !i?.customer) continue;
          await this.saveInvoice(new Invoice({
            invoiceId: i.id,
            invoiceNumber: i.id,
            customerId: i.customer,
            periodId: i.issue ? String(i.issue).slice(0, 7) : null,
            type: i.type || "ONE_OFF",
            status: normalizeInvoiceStatus(i.status),
            issueDate: i.issue || null,
            dueDate: i.due || null,
            paymentMethod: i.payment || "Bank transfer",
            taxRate: i.taxRate || 0,
            lines: (i.lines || []).map((l) => ({
              description: l[0],
              quantity: l[1],
              unitPriceCents: l[2],
              taxRate: l[3] ?? i.taxRate ?? 0
            }))
          }));
        }
      } else if (key === "invStatus" && typeof value === "object") {
        for (const [id, patch] of Object.entries(value)) {
          if (patch?.status) {
            await this.sql`
              UPDATE invoices SET status = ${normalizeInvoiceStatus(patch.status)}, updated_at = NOW()
              WHERE invoice_id = ${id}
            `;
          }
        }
      } else if (key === "periodLocks" && typeof value === "object") {
        for (const [periodId, patch] of Object.entries(value)) {
          await this.savePeriod(new FinancialPeriod({ periodId, locked: Boolean(patch?.locked) }));
        }
      }
    } catch (err) {
      console.warn("Relational sync warning for key", key, err.message);
    }
  }
}
