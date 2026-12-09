# ada-project

Sistema de gestión de clientes, suscripciones, facturación recurrente y conciliación bancaria.

## Diagramas de Clases

El diagrama de clases principal se encuentra en [`doc/src/class-diagrams/ClassDiagram.pu`](doc/src/class-diagrams/ClassDiagram.pu) (renderizado en [`doc/class-diagrams/ClassDiagram.png`](doc/class-diagrams/ClassDiagram.png) y [`doc/class-diagrams/ClassDiagram.svg`](doc/class-diagrams/ClassDiagram.svg)), junto con vistas específicas para los patrones de diseño:
- **Creational — Builder:** [`ClassDiagram-Creational-Builder.pu`](doc/src/class-diagrams/ClassDiagram-Creational-Builder.pu)
- **Creational — Factory Method:** [`ClassDiagram-Creational-FactoryMethod.pu`](doc/src/class-diagrams/ClassDiagram-Creational-FactoryMethod.pu)
- **Behavioral — State:** [`ClassDiagram-Behavioral-State.pu`](doc/src/class-diagrams/ClassDiagram-Behavioral-State.pu)
- **Behavioral — Strategy:** [`ClassDiagram-Behavioral-Strategy.pu`](doc/src/class-diagrams/ClassDiagram-Behavioral-Strategy.pu)

Está diseñado como **un único diagrama legible** centrado en el flujo principal del sistema bajo una arquitectura por capas (Presentation, Application, Domain e Infrastructure):

1. **Presentation (`com.invoicingsystem.presentation`):** Vistas de entrada (`PortalDashboardView`, `CustomerManagementView`, `InvoicingView`, `ReconciliationView`) que delegan las acciones del usuario en los controladores de aplicación.
2. **Application (`com.invoicingsystem.application`):** Controladores con responsabilidad única (`AccessController`, `CustomerController`, `SubscriptionController`, `InvoicingController`, `FinancialPeriodController`, `ReconciliationController`) que orquestan los casos de uso troncales.
3. **Domain (`com.invoicingsystem.domain`):**
   - **Acceso:** `User` y `AccessRole` para control de permisos.
   - **CRM y Suscripciones:** `Customer`, `Contact`, `BillingPlan` y `Subscription` modelan el alta de empresas, sus contactos y los acuerdos de facturación recurrente.
   - **Facturación y Períodos:** `Invoice`, `InvoiceLine`, `FinancialPeriod` y `InvoiceState` (`DraftState`, `ReadyState`, `IssuedState`, `SentState`, `OverdueState`, `PaidState`, `PartiallyReconciledState`) gestionan el ciclo de vida de facturas recurrentes/manuales y el cierre contable.
   - **Conciliación y Reglas de Notificación:** `BankTransaction`, `PaymentAllocation`, `Notification` y `NotificationRule` (`NotificationCondition`) enlazan los cobros bancarios con las facturas y la evaluación de avisos.
   - **Puertos (`<<interface>>`):** `BankingPaymentGateway`, `NotificationGateway` y `BusinessCalendarService`.
4. **Infrastructure (`com.invoicingsystem.infrastructure`):** Adaptadores concretos (`BankingApiAdapter`, `SmtpNotificationAdapter`, `RegionalCalendarAdapter`) y decoradores de notificación que implementan los puertos del dominio.

## Documentación de Patrones de Diseño

La justificación y detalle de los patrones aplicados (6 en total) se encuentra en `doc/src/design-patterns/`:

- **Creacionales ([`CreationalDesignPatterns.md`](doc/src/design-patterns/CreationalDesignPatterns.md)):** `Builder` (construcción de borradores de `Invoice` vía `InvoiceBuilder`) y `Factory Method` (exportación contable vía `ExportService` y `ExportFile`).
- **Estructurales ([`StructuralDesignPatterns.md`](doc/src/design-patterns/StructuralDesignPatterns.md)):** `Adapter` (puertos de dominio e integraciones externas) y `Decorator` (canales y auditoría configurables sobre `NotificationGateway`).
- **De Comportamiento ([`BehavioralDesignPatterns.md`](doc/src/design-patterns/BehavioralDesignPatterns.md)):** `State` (ciclo de vida de `Invoice` vía `InvoiceState`) y `Strategy` (condiciones configurables de `NotificationRule` vía `NotificationCondition`).

### Renderizado de diagramas

```bash
node scripts/render-diagrams.js --svg
```
