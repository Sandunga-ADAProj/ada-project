# Behavioural Design Patterns

This document describes the identification, justification, and application of behavioural design patterns in the customer management, subscription, recurring invoicing, and bank reconciliation system, as modeled in the main class diagram ([`ClassDiagram.pu`](../class-diagrams/ClassDiagram.pu)) and detailed in their dedicated pattern views.

---

## 1. State

### Problem in the System
Invoices pass through multiple stages during their lifecycle (`DRAFT`, `READY`, `ISSUED`, `SENT`, `OVERDUE`, `PARTIALLY_RECONCILED`, `PAID`). Operations such as modification, issuance, payment reconciliation, and reminder eligibility depend directly on the current invoice status:
* Implementing all state-dependent behavior and transition rules inside `Invoice` using conditionals would bloat the class, scatter branching logic, and make lifecycle maintenance error-prone.

### Applied Solution
The **State** pattern encapsulates state-dependent behavior and permitted transitions in separate classes implementing the `InvoiceState` interface. `Invoice` delegates state-dependent operations to its current `InvoiceState` object and replaces it when a valid transition occurs:

| Pattern Role | Elements in `ClassDiagram.pu` |
| :--- | :--- |
| **Context** | `Invoice` |
| **State (`<<interface>>`)** | `InvoiceState` |
| **Concrete States** | `DraftState`, `ReadyState`, `IssuedState`, `SentState`, `OverdueState`, `PaidState`, `PartiallyReconciledState` |
| **Clients** | `InvoicingController`, `ReconciliationController` |

**Permitted State Transitions & Persistence:**

| Current State | Permitted Next States |
| :--- | :--- |
| `DRAFT` | `READY` |
| `READY` | `ISSUED` |
| `ISSUED` | `SENT` |
| `SENT` | `OVERDUE`, `PAID`, `PARTIALLY_RECONCILED` |
| `OVERDUE` | `PAID`, `PARTIALLY_RECONCILED` |
| `PARTIALLY_RECONCILED` | `PAID`, `PARTIALLY_RECONCILED` |
| `PAID` | None |

* Failed invoice delivery preserves `ISSUED` so delivery can be retried without reissuing.
* `InvoiceStatus` is preserved for persistence; when an invoice is loaded from the database, its stored status reconstructs the corresponding `InvoiceState`.
* Financial period restrictions and payment validations must still be satisfied atomically with state transitions.

### Representative Code Snippet
```java
public boolean changeStatus(InvoiceStatus newStatus) {
    InvoiceState next = state.nextState(newStatus);
    if (next == null) {
        return false;
    }
    setState(next);
    return true;
}

public boolean isEditable() {
    return state.isEditable();
}

public boolean isReminderEligible() {
    return state.isReminderEligible() && validateOutstandingBalance();
}
```

### Benefits
* **Encapsulated State Logic:** Replaces large conditional branches with polymorphic dispatch across cohesive state classes.
* **Centralized Transitions:** Enforces valid lifecycle transitions and prevents invalid state changes.
* **Single Responsibility & Testability:** Each invoice state can be tested and evolved independently.

### Related Diagrams & Requirements
* **Class & Sequence Diagrams:** [`ClassDiagram.pu`](../class-diagrams/ClassDiagram.pu), [`ClassDiagram-Behavioral-State.pu`](../class-diagrams/ClassDiagram-Behavioral-State.pu), [`SequenceDiagram-4`](../sequence-diagrams/SequenceDiagram-4-Invoice-Lifecycle-Financial-Period.pu), [`SequenceDiagram-5`](../sequence-diagrams/SequenceDiagram-5-Bank-Reconciliation.pu), [`SequenceDiagram-8`](../sequence-diagrams/SequenceDiagram-8-Automated-Reminders.pu)
* **Requirements:** `FR-2.3.2`, `FR-2.4`, `FR-2.7`, `FR-3.2`, `FR-3.3`, `FR-4.1.2`, `FR-4.1.3`, `UC-15`, `UC-20`, `UC-22`, `UC-23`

---

## 2. Strategy

### Problem in the System
Administrators can configure custom notification rules based on different business conditions—such as overdue invoices, outstanding balances, and customer account standing (`FR-4.3`, `UC-24`):
* Implementing all condition checks directly inside `InvoicingController` or `NotificationRule` with `if/else` chains would tightly couple notification scheduling to specific business rules and violate the Open/Closed Principle whenever a new condition type is added.

### Applied Solution
The **Strategy** pattern encapsulates each notification condition in its own class implementing `NotificationCondition`. `NotificationRule` acts as the context and delegates evaluation to its configured strategy using `NotificationEvaluationContext` (`customer`, optional `invoice`, `evaluationDate`):

| Pattern Role | Elements in `ClassDiagram.pu` |
| :--- | :--- |
| **Context** | `NotificationRule` |
| **Strategy (`<<interface>>`)** | `NotificationCondition` |
| **Concrete Strategies** | `OverdueCondition`, `OutstandingBalanceCondition`, `AccountStandingCondition` |
| **Evaluation Context (`<<value object>>`)** | `NotificationEvaluationContext` |
| **Client** | `InvoicingController` |

**Concrete Strategies & Persistence (`NOTIFICATION_RULE`):**

| Strategy | `triggerType` | Persistent Attributes |
| :--- | :--- | :--- |
| `OverdueCondition` | `OVERDUE` | `overdueDays` (`int`) |
| `OutstandingBalanceCondition` | `OUTSTANDING_BALANCE` | `thresholdAmount` (`BigDecimal`), `thresholdCurrency` (`String`) |
| `AccountStandingCondition` | `ACCOUNT_STANDING` | `targetAccountStanding` (`AccountStanding`) |

* Mandatory payment reminders remain independent of custom notification strategies.

### Representative Code Snippet
```java
public interface NotificationCondition {
    boolean evaluate(NotificationEvaluationContext context);
}

public class NotificationRule {
    private boolean enabled;
    private NotificationCondition condition;

    public void setCondition(NotificationCondition condition) {
        this.condition = condition;
    }

    public boolean evaluate(NotificationEvaluationContext context) {
        return enabled && condition != null && condition.evaluate(context);
    }
}
```

### Benefits
* **Interchangeable Business Rules:** Conditions can be selected, configured, and extended without modifying `NotificationRule` or controllers.
* **Eliminates Conditional Branching:** Isolates each evaluation algorithm in a small, testable class.
* **Open/Closed Compliance:** Adding a new trigger condition only requires a new `NotificationCondition` implementation.

### Related Diagrams & Requirements
* **Class, Sequence & ERD Diagrams:** [`ClassDiagram.pu`](../class-diagrams/ClassDiagram.pu), [`ClassDiagram-Behavioral-Strategy.pu`](../class-diagrams/ClassDiagram-Behavioral-Strategy.pu), [`SequenceDiagram-8`](../sequence-diagrams/SequenceDiagram-8-Automated-Reminders.pu), [`07-Notifications.puml`](../erd/views/07-Notifications.puml)
* **Requirements:** `FR-4.1.2`, `FR-4.3`, `UC-23`, `UC-24`
