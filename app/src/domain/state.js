import { InvoiceStatus, normalizeInvoiceStatus } from "./enums.js";

/**
 * Behavioral Pattern: State (Invoice Lifecycle)
 * Concrete states: DraftState, ReadyState, IssuedState, SentState,
 * OverdueState, PartiallyReconciledState, PaidState.
 */

export class InvoiceState {
  getStatus() {
    throw new Error("InvoiceState.getStatus() must be implemented by subclass");
  }

  nextState(_newStatus) {
    return null;
  }

  isEditable() {
    return false;
  }

  isReminderEligible() {
    return false;
  }
}

export class DraftState extends InvoiceState {
  getStatus() {
    return InvoiceStatus.DRAFT;
  }

  nextState(newStatus) {
    const target = normalizeInvoiceStatus(newStatus);
    if (target === InvoiceStatus.READY) return new ReadyState();
    return null;
  }

  isEditable() {
    return true;
  }
}

export class ReadyState extends InvoiceState {
  getStatus() {
    return InvoiceStatus.READY;
  }

  nextState(newStatus) {
    const target = normalizeInvoiceStatus(newStatus);
    if (target === InvoiceStatus.ISSUED) return new IssuedState();
    return null;
  }

  isEditable() {
    return true;
  }
}

export class IssuedState extends InvoiceState {
  getStatus() {
    return InvoiceStatus.ISSUED;
  }

  nextState(newStatus) {
    const target = normalizeInvoiceStatus(newStatus);
    if (target === InvoiceStatus.SENT) return new SentState();
    return null;
  }
}

export class SentState extends InvoiceState {
  getStatus() {
    return InvoiceStatus.SENT;
  }

  nextState(newStatus) {
    const target = normalizeInvoiceStatus(newStatus);
    if (target === InvoiceStatus.OVERDUE) return new OverdueState();
    if (target === InvoiceStatus.PAID) return new PaidState();
    if (target === InvoiceStatus.PARTIALLY_RECONCILED) return new PartiallyReconciledState();
    return null;
  }

  isReminderEligible() {
    return true;
  }
}

export class OverdueState extends InvoiceState {
  getStatus() {
    return InvoiceStatus.OVERDUE;
  }

  nextState(newStatus) {
    const target = normalizeInvoiceStatus(newStatus);
    if (target === InvoiceStatus.PAID) return new PaidState();
    if (target === InvoiceStatus.PARTIALLY_RECONCILED) return new PartiallyReconciledState();
    return null;
  }

  isReminderEligible() {
    return true;
  }
}

export class PartiallyReconciledState extends InvoiceState {
  getStatus() {
    return InvoiceStatus.PARTIALLY_RECONCILED;
  }

  nextState(newStatus) {
    const target = normalizeInvoiceStatus(newStatus);
    if (target === InvoiceStatus.PAID) return new PaidState();
    if (target === InvoiceStatus.PARTIALLY_RECONCILED) return new PartiallyReconciledState();
    return null;
  }

  isReminderEligible() {
    return true;
  }
}

export class PaidState extends InvoiceState {
  getStatus() {
    return InvoiceStatus.PAID;
  }

  nextState(_newStatus) {
    return null;
  }
}

/**
 * Reconstructs the concrete InvoiceState from a persisted InvoiceStatus.
 */
export function stateFromStatus(status) {
  switch (normalizeInvoiceStatus(status)) {
    case InvoiceStatus.DRAFT:
      return new DraftState();
    case InvoiceStatus.READY:
      return new ReadyState();
    case InvoiceStatus.ISSUED:
      return new IssuedState();
    case InvoiceStatus.SENT:
      return new SentState();
    case InvoiceStatus.OVERDUE:
      return new OverdueState();
    case InvoiceStatus.PARTIALLY_RECONCILED:
      return new PartiallyReconciledState();
    case InvoiceStatus.PAID:
      return new PaidState();
    default:
      return new DraftState();
  }
}
