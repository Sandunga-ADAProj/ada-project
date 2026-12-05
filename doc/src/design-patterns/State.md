# State — Behavioral Design Pattern

## 1. Motivation

Invoices pass through different stages during their lifecycle. Operations such as modification, issuance, payment reconciliation and reminder eligibility depend on their current status.

Implementing all state-dependent behavior directly within the Invoice class would introduce complex conditional logic and make lifecycle management more difficult to maintain.

## 2. Proposed Solution

The State pattern encapsulates state-dependent behavior and permitted transitions in separate classes implementing the InvoiceState interface.

The Invoice class delegates state-dependent operations to its current InvoiceState object. When a valid transition occurs, the current state object is replaced by the corresponding concrete state.

## 3. Pattern Participants

| Participant | Class |
|---|---|
| Context | Invoice |
| State | InvoiceState |
| Concrete State | DraftState |
| Concrete State | ReadyState |
| Concrete State | IssuedState |
| Concrete State | SentState |
| Concrete State | OverdueState |
| Concrete State | PaidState |
| Concrete State | PartiallyReconciledState |
| Client | InvoicingAndBillingController |
| Client | ReconciliationController |

## 4. Permitted State Transitions

| Current State | Permitted Next States |
|---|---|
| DRAFT | READY |
| READY | ISSUED |
| ISSUED | SENT |
| SENT | OVERDUE, PAID, PARTIALLY_RECONCILED |
| OVERDUE | PAID, PARTIALLY_RECONCILED |
| PARTIALLY_RECONCILED | PAID, PARTIALLY_RECONCILED |
| PAID | None |

Failed invoice delivery preserves the ISSUED state, allowing delivery to be retried without reissuing the invoice.

Partially reconciled invoices retain their current state until full payment is received. Overdue conditions can still be evaluated using the invoice due date and outstanding balance.

Financial period restrictions, payment validations and other business constraints must also be satisfied before performing state transitions.

## 5. Implementation

The following Java snippet illustrates the delegation performed by Invoice:

```java
public boolean changeStatus(InvoiceStatus newStatus) {
    InvoiceState next = state.nextState(newStatus);

    if (next == null) {
        return false;
    }

    setState(next);
    return true;
}
```

State-dependent operations are also delegated to the current state:

```java
public boolean isEditable() {
    return state.isEditable();
}

public boolean isReminderEligible() {
    return state.isReminderEligible()
        && validateOutstandingBalance();
}

public InvoiceStatus getStatus() {
    return state.getStatus();
}
```

These snippets illustrate the State pattern delegation mechanism. Additional business validations must be enforced by the corresponding domain and application operations.

Payment allocation, bank transaction updates and invoice state transitions must be performed atomically. Invalid transitions must not leave the reconciliation process partially completed.

## 6. Persistence

The existing InvoiceStatus enumeration is preserved for persistence and reporting.

When an invoice is retrieved from the database, its stored status is used to reconstruct the corresponding concrete InvoiceState object.

No additional database tables are required.

## 7. Design Benefits

- Encapsulates state-dependent behavior.
- Reduces complex conditional statements.
- Improves compliance with the Single Responsibility Principle.
- Facilitates independent testing of individual invoice states.
- Centralizes the responsibility for permitted state transitions.
- Prevents invalid invoice lifecycle transitions when combined with the required business validations.

## 8. Modified Diagrams

- ClassDiagram.pu
- ClassDiagram-2-invoicing-banking.pu
- SequenceDiagram-4-Invoice-Lifecycle-Financial-Period.pu
- SequenceDiagram-5-Bank-Reconciliation.pu
- SequenceDiagram-8-Automated-Reminders.pu

## 9. Requirements Traceability

- FR-2.3.2 — Test invoice deletion.
- FR-2.4 — Invoice lifecycle and status management.
- FR-2.7 — Financial period restrictions.
- FR-3.2 — Automated reconciliation.
- FR-3.3 — Payment reconciliation exceptions.
- FR-4.1.2 — Automated reminders.
- FR-4.1.3 — Periodic overdue reminders.
- UC-15 — Invoice issuance.
- UC-20 — Automated payment reconciliation.
- UC-22 — Manual payment reconciliation.
- UC-23 — Automated notifications.