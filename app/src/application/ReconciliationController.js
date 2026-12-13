import { InvoiceStatus } from "../domain/enums.js";
import { PaymentAllocation } from "../domain/reconciliation.js";

/**
 * Application Layer: ReconciliationController (com.invoicingsystem.application)
 */
export class ReconciliationController {
  constructor(repository, bankingGateway = null) {
    this.repository = repository;
    this.bankingGateway = bankingGateway;
  }

  async runAutomatedReconciliation(checkpoint = new Date().toISOString()) {
    if (!this.bankingGateway) return [];
    const transactions = await this.bankingGateway.fetchTransactionsSince(checkpoint);
    const invoices = await this.repository.findAllInvoices();
    const matched = [];

    for (const tx of transactions) {
      if (tx.reconciled) continue;
      const target = invoices.find(
        (inv) => inv.getOutstandingBalance() === tx.amountCents && inv.getStatus() !== InvoiceStatus.PAID
      );
      if (target) {
        const allocation = await this.resolveUnmatchedTransaction(tx.txId, target.invoiceNumber, tx);
        if (allocation) matched.push(allocation);
      } else {
        await this.repository.saveBankTransaction(tx);
      }
    }
    return matched;
  }

  async resolveUnmatchedTransaction(txId, invoiceNumber, txObj = null) {
    const tx = txObj || (await this.repository.findBankTransactionById(txId));
    const invoice = await this.repository.findInvoiceById(invoiceNumber);
    if (!tx || !invoice) return null;

    const outstanding = invoice.getOutstandingBalance();
    const allocated = Math.min(tx.amountCents, outstanding);
    const allocation = new PaymentAllocation({
      allocationId: `ALLOC-${Date.now()}`,
      txId: tx.txId,
      invoiceId: invoice.invoiceId,
      amountCents: allocated,
      allocationDate: new Date().toISOString().slice(0, 10)
    });

    invoice.allocatedCents += allocated;
    const nextStatus = invoice.getOutstandingBalance() === 0
      ? InvoiceStatus.PAID
      : InvoiceStatus.PARTIALLY_RECONCILED;
    invoice.changeStatus(nextStatus);
    tx.markReconciled();

    await this.repository.savePaymentAllocation(allocation);
    await this.repository.saveBankTransaction(tx);
    await this.repository.saveInvoice(invoice);
    return allocation;
  }
}
