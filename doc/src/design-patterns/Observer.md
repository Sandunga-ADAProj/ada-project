# Observer — Behavioral Design Pattern

## 1. Motivation

Invoice lifecycle events trigger multiple operations, including administrator notifications, reminder cancellation and audit recording.

Implementing these responsibilities directly within the invoicing and reconciliation controllers would increase coupling and make introducing additional reactions more difficult.

## 2. Proposed Solution

The Observer pattern establishes a one-to-many relationship between an event publisher and its registered observers.

When an invoice is issued or fully paid, an InvoiceEvent is generated. The InvoiceEventPublisher dispatches the event to the applicable observers, allowing each observer to execute its own responsibility independently.

## 3. Pattern Participants

| Participant | Class |
|---|---|
| Subject / Publisher | InvoiceEventPublisher |
| Observer interface | InvoiceEventObserver |
| Concrete Observer | InvoiceNotificationObserver |
| Concrete Observer | ReminderCancellationObserver |
| Concrete Observer | InvoiceAuditObserver |
| Event | InvoiceEvent |
| Client | InvoicingAndBillingController |
| Client | ReconciliationController |

## 4. Event Types and Observer Responsibilities

| Observer | INVOICE_ISSUED | INVOICE_PAID |
|---|---|---|
| InvoiceNotificationObserver | Notify administrators | Notify administrators |
| ReminderCancellationObserver | No action | Cancel pending reminders |
| InvoiceAuditObserver | Record issuance audit | Record payment audit |

Observers are registered during system initialization using stable and unique identifiers.

Customer invoice delivery remains the responsibility of InvoicingAndBillingController because its result determines the transition from ISSUED to SENT.

Partial payments do not generate INVOICE_PAID events.

## 5. Implementation

The observer interface defines a common notification operation:

```java
public interface InvoiceEventObserver {
    void update(InvoiceEvent event);
}
```

The following example illustrates how the reminder cancellation observer reacts to invoice payment events:

```java
public class ReminderCancellationObserver
        implements InvoiceEventObserver {

    private final NotificationRepository notificationRepository;

    public ReminderCancellationObserver(
            NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    @Override
    public void update(InvoiceEvent event) {
        if (event.getType() == InvoiceEventType.INVOICE_PAID) {
            notificationRepository.cancelPendingReminders(
                event.getInvoiceNumber()
            );
        }
    }
}
```

Observer registration is performed during application initialization:

```java
publisher.subscribe(notificationObserver);
publisher.subscribe(reminderCancellationObserver);
publisher.subscribe(auditObserver);
```

These snippets illustrate the pattern structure and are not a complete implementation of the persistence and retry mechanisms.

## 6. Reliable Event Delivery

The Observer pattern is complemented by a Transactional Outbox mechanism.

Two persistent entities support this mechanism:

- INVOICE_EVENT: stores invoice lifecycle events.
- INVOICE_EVENT_DELIVERY: tracks the processing status of each applicable observer.

Events and their delivery records are persisted atomically with the corresponding business operation. Observer execution takes place after the transaction commits.

Each delivery has an independent processing status:

- PENDING
- PROCESSING
- COMPLETED
- FAILED

Failed or pending deliveries can be recovered by a scheduled retry process. Expired processing leases can also be reclaimed.

Atomic delivery claims prevent multiple workers from simultaneously claiming the same available delivery. The attempt counter acts as a concurrency token to prevent obsolete workers from overwriting newer processing attempts.

Observer operations must be idempotent because event delivery follows an at-least-once processing model.

## 7. Transactional Consistency

Payment allocation, bank transaction status, invoice state and customer account standing remain part of the reconciliation transaction.

Observer failures must not roll back committed financial operations.

Reminder cancellation is performed independently after payment confirmation. To prevent obsolete reminders from being dispatched while cancellation is pending, the reminder scheduler must revalidate invoice eligibility and coordinate dispatch authorization with concurrent reconciliation.

Previously dispatched notifications remain in the notification history.

## 8. Design Benefits

- Reduces coupling between business controllers and secondary operations.
- Separates notification, reminder cancellation and auditing responsibilities.
- Improves extensibility by allowing additional observers to be registered.
- Supports independent recovery of failed observer operations.
- Facilitates independent testing of individual observers.
- Preserves financial transaction consistency.
- Improves compliance with the Single Responsibility and Open/Closed Principles.

## 9. Modified Diagrams

### Class diagrams

- ClassDiagram.pu
- ClassDiagram-2-invoicing-banking.pu
- ClassDiagram-3-notifications-admin.pu

### Sequence diagrams

- SequenceDiagram-4-Invoice-Lifecycle-Financial-Period.pu
- SequenceDiagram-5-Bank-Reconciliation.pu
- SequenceDiagram-8-Automated-Reminders.pu
- SequenceDiagram-10-Invoice-Event-Delivery.pu (new diagram)

### Entity-Relationship diagrams

- 07-Notifications.puml

## 10. Requirements Traceability

- FR-2.4 — Invoice lifecycle and status management.
- FR-3.2 — Automated payment reconciliation.
- FR-3.3 — Payment reconciliation exceptions.
- FR-4.1.1 — Invoice notifications.
- FR-4.1.2 — Automated reminders.
- FR-4.2.1 — Administrator notifications.
- UC-15 — Invoice issuance.
- UC-20 — Automated payment reconciliation.
- UC-22 — Manual payment reconciliation.
- UC-23 — Automated notifications.

The Transactional Outbox is an architectural design decision introduced to improve event delivery reliability rather than a separate explicit client requirement.