/**
 * Banking & Reconciliation domain entities (com.invoicingsystem.domain)
 */

export class BankTransaction {
  constructor({ txId, reference = "", amountCents = 0, valueDate = null, reconciled = false }) {
    this.txId = txId;
    this.reference = reference;
    this.amountCents = Number(amountCents) || 0;
    this.valueDate = valueDate;
    this.reconciled = Boolean(reconciled);
  }

  markReconciled() {
    this.reconciled = true;
  }
}

export class PaymentAllocation {
  constructor({ allocationId, txId, invoiceId, amountCents = 0, allocationDate = null }) {
    this.allocationId = allocationId;
    this.txId = txId;
    this.invoiceId = invoiceId;
    this.amountCents = Number(amountCents) || 0;
    this.allocationDate = allocationDate;
  }
}
