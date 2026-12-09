# Structural Design Patterns

This document describes the identification, justification, and application of structural design patterns in the customer management, subscription, recurring invoicing, and bank reconciliation system, as modeled in the main class diagram ([`ClassDiagram.pu`](../class-diagrams/ClassDiagram.pu)).

---

## 1. Adapter

### Problem in the System
The domain core needs to communicate with external services and libraries (a banking gateway to fetch transactions, an SMTP server to send emails, and a regional calendar library to check public holidays), but each external provider exposes its own API with incompatible method signatures, data types, and conventions:
* Coupling application controllers (`ReconciliationController`, `InvoicingController`, `CustomerController`) directly to external clients such as `StripeApiClient`, `SmtpMailClient`, or `HolidayCalendarLib` would violate the Open/Closed Principle and make switching providers or writing unit tests difficult.

### Applied Solution
The **Adapter** pattern is applied through outbound ports (Client Interfaces) defined in `com.invoicingsystem.domain` and concrete adapters in `com.invoicingsystem.infrastructure` that wrap the incompatible external services:

| Pattern Role | Elements in `ClassDiagram.pu` |
| :--- | :--- |
| **Client** | `ReconciliationController`, `InvoicingController`, `CustomerController` |
| **Client Interface (`<<interface>>`)** | `BankingPaymentGateway`, `NotificationGateway`, `BusinessCalendarService` |
| **Adapter** | `BankingApiAdapter`, `SmtpNotificationAdapter`, `RegionalCalendarAdapter` |
| **Service / Adaptee** | `StripeApiClient`, `SmtpMailClient`, `HolidayCalendarLib` |

### Representative Code Snippet
```java
public class BankingApiAdapter implements BankingPaymentGateway {
    private final StripeApiClient stripeClient;

    public BankingApiAdapter(StripeApiClient stripeClient) {
        this.stripeClient = stripeClient;
    }

    @Override
    public List<BankTransaction> fetchTransactionsSince(LocalDateTime checkpoint) {
        long epoch = checkpoint.toEpochSecond(ZoneOffset.UTC);
        List<ChargeDTO> charges = stripeClient.listCharges(epoch);
        return mapToDomainTransactions(charges);
    }
}
```

### Benefits
* **Decoupling and Dependency Inversion:** The domain and controllers only depend on domain-owned interfaces (`BankingPaymentGateway`, `NotificationGateway`, `BusinessCalendarService`).
* **Non-Invasive Reuse:** Third-party libraries or external APIs can be integrated without modifying their source code or polluting the domain model with external DTOs.
* **Easy Provider Replacement:** Switching banking or email providers only requires implementing a new adapter for the corresponding port.

### Related Diagrams & Requirements
* **Class Diagrams:** [`ClassDiagram-Structural-Adapter.pu`](../class-diagrams/ClassDiagram-Structural-Adapter.pu), [`ClassDiagram.pu`](../class-diagrams/ClassDiagram.pu)
* **Requirements:** `NFR-2.3` (external provider decoupling)

---

## 2. Decorator

### Problem in the System
According to the notification dispatch and trigger configuration use cases (`UC-23` and `UC-24`), a notification may require different delivery channels and cross-cutting behaviors depending on the active rule or configuration:
* Base email delivery (`FR-4.1`).
* Additional **SMS** delivery when enabled by the notification rule (`UC-24`).
* **In-portal alert** on the administrator dashboard (`FR-4.2`).
* **Audit trail** logging (`FR-5.4`).

Implementing every possible combination through static inheritance (`EmailAndSmsNotifier`, `EmailAndPortalNotifier`, `EmailSmsAndAuditNotifier`, etc.) would cause a **combinatorial explosion of subclasses**, duplicated logic, and no ability to enable or disable channels dynamically at runtime.

### Applied Solution
The **Decorator** pattern is applied over the `NotificationGateway` port, allowing channels and cross-cutting responsibilities to be stacked dynamically based on the active configuration:

| Pattern Role | Elements in `ClassDiagram.pu` |
| :--- | :--- |
| **Component (`<<interface>>`)** | `NotificationGateway` |
| **Concrete Component** | `SmtpNotificationAdapter` |
| **Base Decorator (`abstract`)** | `NotificationDecorator` (holds `# wrappee: NotificationGateway`) |
| **Concrete Decorators** | `SmsNotificationDecorator`, `PortalAlertNotificationDecorator`, `AuditLoggingNotificationDecorator` |

### Representative Code Snippet
```java
public abstract class NotificationDecorator implements NotificationGateway {
    protected final NotificationGateway wrappee;

    protected NotificationDecorator(NotificationGateway wrappee) {
        this.wrappee = wrappee;
    }

    @Override
    public boolean sendNotification(String email, String subject, String body) {
        return wrappee.sendNotification(email, subject, body);
    }
}

public class SmsNotificationDecorator extends NotificationDecorator {
    public SmsNotificationDecorator(NotificationGateway wrappee) {
        super(wrappee);
    }

    @Override
    public boolean sendNotification(String email, String subject, String body) {
        boolean sent = super.sendNotification(email, subject, body);
        sendSmsFallbackOrFollowUp(email, subject);
        return sent;
    }
}

// Dynamic runtime composition based on configuration (UC-24):
NotificationGateway notifier = new SmtpNotificationAdapter(smtpClient);
if (smsEnabled) {
    notifier = new SmsNotificationDecorator(notifier);
}
if (portalAlert) {
    notifier = new PortalAlertNotificationDecorator(notifier);
}
notifier = new AuditLoggingNotificationDecorator(notifier);
notifier.sendNotification(email, subject, body);
```

### Benefits
* **Flexible Runtime Composition:** Channels and responsibilities are activated and combined according to configured rules without modifying controllers (`CustomerController`, `InvoicingController`).
* **No Subclass Explosion:** Each channel or responsibility is isolated in a single, small, cohesive class.
* **Full Compatibility:** By sharing the `NotificationGateway` interface, existing clients and sequence diagrams work transparently with the decorated object.

### Related Diagrams & Requirements
* **Class Diagrams:** [`ClassDiagram-Structural-Decorator.pu`](../class-diagrams/ClassDiagram-Structural-Decorator.pu), [`ClassDiagram.pu`](../class-diagrams/ClassDiagram.pu)
* **Requirements:** `FR-4.1`, `FR-4.2`, `FR-5.4`, `UC-23`, `UC-24`
