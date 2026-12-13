import { normalizeAccountStanding } from "./enums.js";

/**
 * Behavioral Pattern: Strategy (NotificationRule & NotificationCondition)
 * Concrete strategies: OverdueCondition, OutstandingBalanceCondition, AccountStandingCondition.
 */

export class NotificationEvaluationContext {
  constructor({ customer, invoice = null, evaluationDate }) {
    this.customer = customer;
    this.invoice = invoice;
    this.evaluationDate = evaluationDate;
  }
}

export class NotificationCondition {
  evaluate(_context) {
    throw new Error("NotificationCondition.evaluate() must be implemented by concrete strategy");
  }
}

export class OverdueCondition extends NotificationCondition {
  constructor(overdueDays = 0) {
    super();
    this.overdueDays = Number(overdueDays) || 0;
  }

  evaluate(context) {
    const inv = context?.invoice;
    if (!inv || !inv.dueDate || !context.evaluationDate) return false;
    if (inv.getOutstandingBalance() <= 0) return false;
    const dueMs = Date.parse(inv.dueDate);
    const evalMs = Date.parse(context.evaluationDate);
    if (Number.isNaN(dueMs) || Number.isNaN(evalMs)) return false;
    const diffDays = Math.floor((evalMs - dueMs) / 86400000);
    return diffDays >= this.overdueDays;
  }
}

export class OutstandingBalanceCondition extends NotificationCondition {
  constructor(thresholdAmountCents = 0, thresholdCurrency = "USD") {
    super();
    this.thresholdAmountCents = Number(thresholdAmountCents) || 0;
    this.thresholdCurrency = thresholdCurrency;
  }

  evaluate(context) {
    const cust = context?.customer;
    if (!cust) return false;
    if (this.thresholdCurrency && cust.currency && cust.currency !== this.thresholdCurrency) {
      return false;
    }
    return cust.getOutstandingBalance() >= this.thresholdAmountCents;
  }
}

export class AccountStandingCondition extends NotificationCondition {
  constructor(targetAccountStanding) {
    super();
    this.targetAccountStanding = normalizeAccountStanding(targetAccountStanding);
  }

  evaluate(context) {
    const cust = context?.customer;
    if (!cust) return false;
    return cust.getStanding() === this.targetAccountStanding;
  }
}

export class NotificationRule {
  constructor({
    ruleId,
    triggerType,
    delayDays = 0,
    overdueIntervalDays = 0,
    enabled = true,
    condition = null
  }) {
    this.ruleId = ruleId;
    this.triggerType = triggerType;
    this.delayDays = Number(delayDays) || 0;
    this.overdueIntervalDays = Number(overdueIntervalDays) || 0;
    this.enabled = Boolean(enabled);
    this.condition = condition;
  }

  setCondition(condition) {
    this.condition = condition;
  }

  evaluate(context) {
    return this.enabled && this.condition != null && this.condition.evaluate(context);
  }
}

export class Notification {
  constructor({
    notificationId,
    invoiceId = null,
    recipientUserId = null,
    recipientEmail,
    scheduledDate = null,
    sentAt = null,
    status = "SCHEDULED"
  }) {
    this.notificationId = notificationId;
    this.invoiceId = invoiceId;
    this.recipientUserId = recipientUserId;
    this.recipientEmail = recipientEmail;
    this.scheduledDate = scheduledDate;
    this.sentAt = sentAt;
    this.status = status;
  }
}
