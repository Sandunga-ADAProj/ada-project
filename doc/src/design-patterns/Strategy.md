# Strategy — Behavioral Design Pattern

## 1. Motivation

The system allows administrators to configure custom notification rules based on different business conditions, such as overdue invoices, outstanding balances and customer account standing.

Implementing all these conditions directly within the notification controller would introduce multiple conditional branches and increase coupling between notification processing and business rules.

## 2. Proposed Solution

The Strategy pattern encapsulates each notification condition in a separate class implementing a common NotificationCondition interface.

NotificationRule acts as the context and delegates condition evaluation to its configured strategy.

This allows new notification conditions to be introduced without modifying the existing evaluation mechanism.

## 3. Pattern Participants

| Participant | Class |
|---|---|
| Context | NotificationRule |
| Strategy interface | NotificationCondition |
| Concrete Strategy | OverdueCondition |
| Concrete Strategy | OutstandingBalanceCondition |
| Concrete Strategy | AccountStandingCondition |
| Evaluation context | NotificationEvaluationContext |
| Client | InvoicingAndBillingController |

## 4. Concrete Strategies

### OverdueCondition

Evaluates whether an invoice satisfies the configured overdue period.

Parameter:
- days: int

### OutstandingBalanceCondition

Evaluates whether the outstanding balance satisfies a configured monetary threshold.

Parameters:
- threshold: BigDecimal
- thresholdCurrency: String

Monetary comparisons must use compatible currencies. Monetary thresholds are configured in euros,
as specified by FR-4.3.

### AccountStandingCondition

Evaluates whether the customer has the configured account standing.

Parameter:
- standing: AccountStanding

Supported account standing values include UP_TO_DATE, OVERDUE, SUSPENDED and IN_DISPUTE.

## 5. Implementation

The common strategy interface defines the evaluation operation:

```java
public interface NotificationCondition {
    boolean evaluate(NotificationEvaluationContext context);
}
```

The NotificationRule delegates evaluation to its configured strategy:

```java
public class NotificationRule {

    private boolean enabled;
    private NotificationCondition condition;

    public void setCondition(NotificationCondition condition) {
        this.condition = condition;
    }

    public boolean evaluate(NotificationEvaluationContext context) {
        return enabled
            && condition != null
            && condition.evaluate(context);
    }
}
```

The NotificationEvaluationContext provides the information required by the concrete strategies:

- Customer.
- Invoice, when applicable.
- Evaluation date.

These code snippets illustrate the proposed pattern structure.

## 6. Persistence

The configured strategy is persisted through the existing NOTIFICATION_RULE entity.

The triggerType attribute identifies the concrete strategy, while condition-specific attributes store its parameters.

| Strategy | Persistent attributes |
|---|---|
| OVERDUE | overdueDays |
| OUTSTANDING_BALANCE | thresholdAmount, thresholdCurrency |
| ACCOUNT_STANDING | targetAccountStanding |

The appropriate NotificationCondition implementation is reconstructed when the notification rule is loaded.

Each custom notification rule must have exactly one configured strategy. Its parameters must match the selected triggerType.

No separate database table is required for each concrete strategy.

## 7. Integration with Automated Notifications

During scheduled notification processing, the system:

1. Retrieves enabled custom notification rules.
2. Determines the applicable evaluation contexts.
3. Invokes NotificationRule.evaluate(context).
4. Delegates evaluation to the configured concrete strategy.
5. Generates notification occurrences when the condition is satisfied.
6. Applies working-day adjustments, deduplication, atomic dispatch and retry mechanisms.

Mandatory invoice payment reminders remain independent of custom notification strategies.

This ensures that configuring or disabling custom rules does not interfere with mandatory reminder processing.

## 8. Design Benefits

- Encapsulates notification evaluation algorithms.
- Reduces coupling between business conditions and notification processing.
- Avoids large conditional structures in controllers.
- Supports the Open/Closed Principle.
- Separates responsibilities between individual condition implementations.
- Facilitates independent testing of each strategy.
- Simplifies the introduction of new notification conditions.

## 9. Modified Diagrams

### Class diagrams

- ClassDiagram.pu
- ClassDiagram-3-notifications-admin.pu

### Sequence diagrams

- SequenceDiagram-8-Automated-Reminders.pu

### Entity-Relationship diagrams

- 07-Notifications.puml

## 10. Requirements Traceability

- FR-4.3 — Configurable custom notification rules.
- FR-4.1.2 — Automated payment reminders, which remain independent of custom strategies.
- UC-23 — Automated notifications.
- UC-24 — Configure notification triggers.

The Strategy pattern provides an extensible design for evaluating configurable notification conditions while preserving the existing notification infrastructure.