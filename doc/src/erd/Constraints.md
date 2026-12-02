## Customers

- An active customer needs at least one active billing contact with an email. Only one contact can be the active primary contact.
- Recurring billing needs complete tax information and a verified company email.
- Anonymizing a contact removes personal details but keeps the required invoice history. Marketing use needs consent.

## Access

- An access grant applies to a customer or a section, not both. Email verification belongs to a user or a customer, not both.
- Delegations keep the original assignment. Delegates, substitute approvers and guests only have access during their valid period.
- Deactivating a user ends their sessions. Expired or used tokens cannot be reused. At least one SuperAdmin must stay active.

## Pricing

- Prices cannot be negative. The base price must be between the minimum and maximum. Price periods and revenue bands must not overlap for the same scope.
- The billing day is 1 to 31; short months use their last day. Payment terms cannot be negative.
- Discounts need approval before being applied. Percentage discounts cannot exceed 100%. Reviews keep the reviewer, date and reason.
- New prices do not change old invoices. Monthly targets are unique per month and currency and do not affect billing.

## Invoices

- A draft has a permanent `invoiceId`. Its final invoice number is unique and assigned when it is issued.
- Only one recurring invoice is allowed per subscription and billing cycle. The invoice and subscription belong to the same customer.
- Issuing requires at least one line, complete tax details and a final PDF. The due date cannot be before the invoice date. The total equals the subtotal plus tax.
- Issued invoice data cannot be edited or deleted. Failed delivery leaves the invoice issued so sending can be retried.
- A correction is a new invoice with its own number and a reason. `correctedInvoiceId` points to the issued original, never itself or another correction. Both have the same customer and currency.
- Corrections can increase or reduce debt without overwriting the original. A negative correction is not an incoming payment.

## Payments

- Imported transactions are unique by bank connection and external transaction ID.
- Allocations must be positive, use the same currency and not exceed the available payment or invoice balance after corrections.
- Manual allocations record their author. A partial payment does not mark the invoice paid; other unpaid invoices still affect the customer's standing.

## Periods

- Financial periods cannot overlap. A locked period blocks invoice changes unless a SuperAdmin authorizes one specific operation with a reason.
- The exception is used once. It does not reopen the period or allow issued invoice data to be changed.
- Only validated files can be used as attachments. Export versions are unique for the same period, format and filters; corrections require a new version instead of replacing the old file.

## Cancellations

- Only one pending cancellation is allowed per customer. Decisions record the user, date and approved effective date or rejection reason.
- A future cancellation stops recurring billing when that date arrives. Existing debts, reminders and historical invoices remain.

## Notifications

- A notification or fixed rule recipient is a user or a contact, never both. Templates are unique by code, version and channel.
- Retries must not create duplicates. Sent notifications record the sending time; attempts record their result.
- Reminder dates follow the business calendar. Reminders stop once the debt is settled, even if the account is still active.

## Operations

- A bookmark or recent item points to one customer, invoice or contact. A user cannot have duplicate entries for the same target.
- Configuration keeps separate versions with no overlapping validity. Audit records cannot be overwritten.
- Concurrent edits must be checked before saving. Retrying an operation must not create duplicates, and one failed batch item must not stop the rest.

Simple rules belong in SQL constraints. Rules involving several records, balances or permissions also need checks inside a transaction. These are design rules, not rules already running in a database.
