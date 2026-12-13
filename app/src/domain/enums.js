/**
 * Domain enums matching ClassDiagram.pu (com.invoicingsystem.domain)
 */

export const CustomerStatus = Object.freeze({
  PENDING_VERIFICATION: "PENDING_VERIFICATION",
  ACTIVE: "ACTIVE",
  SUSPENDED: "SUSPENDED",
  CANCELLED: "CANCELLED"
});

export const AccountStanding = Object.freeze({
  UP_TO_DATE: "UP_TO_DATE",
  OVERDUE: "OVERDUE",
  SUSPENDED: "SUSPENDED",
  IN_DISPUTE: "IN_DISPUTE"
});

export const InvoiceStatus = Object.freeze({
  DRAFT: "DRAFT",
  READY: "READY",
  ISSUED: "ISSUED",
  SENT: "SENT",
  OVERDUE: "OVERDUE",
  PARTIALLY_RECONCILED: "PARTIALLY_RECONCILED",
  PAID: "PAID"
});

export const InvoiceType = Object.freeze({
  RECURRING: "RECURRING",
  ONE_OFF: "ONE_OFF",
  TEST: "TEST"
});

/**
 * Maps UI status strings (from prototype data.js) to canonical InvoiceStatus enum values.
 */
export function normalizeInvoiceStatus(status) {
  const s = String(status || "DRAFT").trim().toUpperCase();
  if (s === "READY TO ISSUE" || s === "READY") return InvoiceStatus.READY;
  if (s === "PARTIALLY RECONCILED" || s === "PARTIALLY_RECONCILED") return InvoiceStatus.PARTIALLY_RECONCILED;
  if (InvoiceStatus[s]) return InvoiceStatus[s];
  return InvoiceStatus.DRAFT;
}

export function normalizeCustomerStatus(status) {
  const s = String(status || "ACTIVE").trim().toUpperCase();
  if (s === "PENDING ACTIVATION" || s === "PENDING VERIFICATION" || s === "TRIALING") return CustomerStatus.PENDING_VERIFICATION;
  if (CustomerStatus[s]) return CustomerStatus[s];
  return CustomerStatus.ACTIVE;
}

export function normalizeAccountStanding(standing) {
  const s = String(standing || "UP_TO_DATE").trim().toUpperCase();
  if (s === "UP-TO-DATE" || s === "UP_TO_DATE") return AccountStanding.UP_TO_DATE;
  if (s === "OVERDUE") return AccountStanding.OVERDUE;
  if (s === "SUSPENDED") return AccountStanding.SUSPENDED;
  if (s === "IN DISPUTE" || s === "IN_DISPUTE" || s === "PARTIALLY PAID") return AccountStanding.IN_DISPUTE;
  return AccountStanding.UP_TO_DATE;
}
