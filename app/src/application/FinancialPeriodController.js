/**
 * Application Layer: FinancialPeriodController (com.invoicingsystem.application)
 */
export class FinancialPeriodController {
  constructor(repository) {
    this.repository = repository;
  }

  async lockPeriod(periodId) {
    const period = await this.repository.findPeriodById(periodId);
    if (!period) return false;
    period.lock();
    await this.repository.savePeriod(period);
    return true;
  }

  async overridePeriodLock(periodId, invoiceNumber, actor) {
    if (!actor || !actor.hasPermission("override")) {
      return false;
    }
    const period = await this.repository.findPeriodById(periodId);
    if (!period) return false;
    await this.repository.logAudit(
      actor.userId,
      `period:${periodId}:invoice:${invoiceNumber}`,
      "OVERRIDE_LOCK"
    );
    return true;
  }
}
