import { AccountStanding, CustomerStatus, normalizeAccountStanding, normalizeCustomerStatus } from "./enums.js";

/**
 * CRM & Subscription domain entities (com.invoicingsystem.domain)
 */

export class Contact {
  constructor({
    contactId,
    customerId = null,
    name,
    email,
    phone = "",
    roleLabel = "",
    title = "",
    isBillingContact = false,
    active = true,
    consent = ""
  }) {
    this.contactId = contactId;
    this.customerId = customerId;
    this.name = name;
    this.email = email;
    this.phone = phone;
    this.roleLabel = roleLabel;
    this.title = title;
    this.isBillingContact = Boolean(isBillingContact);
    this.active = Boolean(active);
    this.consent = consent;
  }

  anonymize() {
    this.name = `Anonymized Contact (${this.contactId})`;
    this.email = `anonymized+${this.contactId}@redacted.invalid`;
    this.phone = "";
    this.active = false;
    this.isBillingContact = false;
    this.consent = "None";
  }
}

export class BillingPlan {
  constructor({
    planId,
    name,
    basePriceCents,
    minPriceCents = 0,
    maxPriceCents = 0,
    revRange = "",
    scope = "",
    taxCode = "",
    recommended = false
  }) {
    this.planId = planId;
    this.name = name;
    this.basePriceCents = Number(basePriceCents) || 0;
    this.minPriceCents = Number(minPriceCents) || 0;
    this.maxPriceCents = Number(maxPriceCents) || 0;
    this.revRange = revRange;
    this.scope = scope;
    this.taxCode = taxCode;
    this.recommended = Boolean(recommended);
  }
}

export class Subscription {
  constructor({
    subscriptionId,
    customerId = null,
    plan = null,
    startDate,
    billingAnchorDay = 1,
    paymentTermsDays = 30,
    priceCents = 0,
    active = false
  }) {
    this.subscriptionId = subscriptionId;
    this.customerId = customerId;
    this.plan = plan;
    this.startDate = startDate;
    this.billingAnchorDay = Number(billingAnchorDay) || 1;
    this.paymentTermsDays = Number(paymentTermsDays) || 30;
    this.priceCents = Number(priceCents) || 0;
    this.active = Boolean(active);
  }

  activate() {
    if (!this.plan || this.priceCents < 0) return false;
    this.active = true;
    return true;
  }

  cancel() {
    this.active = false;
  }
}

export class Customer {
  constructor({
    customerId,
    name = "",
    tradingName = "",
    legalName,
    taxId = "",
    taxVerified = false,
    companyEmail = "",
    address = "",
    city = "",
    country = "United States",
    currency = "USD",
    sector = "",
    tags = [],
    status = CustomerStatus.ACTIVE,
    standing = AccountStanding.UP_TO_DATE,
    ownerUserId = null,
    calendarRegion = "US",
    balanceCents = 0,
    contacts = [],
    subscriptions = [],
    invoices = []
  }) {
    this.customerId = customerId;
    this.name = name || legalName;
    this.tradingName = tradingName || name || legalName;
    this.legalName = legalName || name;
    this.taxId = taxId;
    this.taxVerified = Boolean(taxVerified);
    this.companyEmail = companyEmail;
    this.address = address;
    this.city = city;
    this.country = country;
    this.currency = currency;
    this.sector = sector;
    this.tags = Array.isArray(tags) ? tags : [];
    this.status = normalizeCustomerStatus(status);
    this.standing = normalizeAccountStanding(standing);
    this.ownerUserId = ownerUserId;
    this.calendarRegion = calendarRegion;
    this.balanceCents = Number(balanceCents) || 0;
    this.contacts = contacts;
    this.subscriptions = subscriptions;
    this.invoices = invoices;
  }

  hasCompleteTaxInfo() {
    return Boolean(this.legalName && this.taxId && this.taxId.trim().length > 0 && this.taxVerified);
  }

  getStanding() {
    return this.standing;
  }

  getOutstandingBalance() {
    if (this.invoices && this.invoices.length > 0) {
      return this.invoices.reduce((sum, inv) => sum + inv.getOutstandingBalance(), 0);
    }
    return this.balanceCents;
  }
}
