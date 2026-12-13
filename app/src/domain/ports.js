/**
 * Outbound Ports (<<interface>> in com.invoicingsystem.domain)
 */

export class BankingPaymentGateway {
  async fetchTransactionsSince(_checkpoint) {
    throw new Error("BankingPaymentGateway.fetchTransactionsSince() must be implemented by adapter");
  }
}

export class NotificationGateway {
  async sendNotification(_email, _subject, _body) {
    throw new Error("NotificationGateway.sendNotification() must be implemented by adapter");
  }
}

export class BusinessCalendarService {
  isWorkingDay(_date, _country) {
    throw new Error("BusinessCalendarService.isWorkingDay() must be implemented by adapter");
  }

  getNextWorkingDay(_date, _country) {
    throw new Error("BusinessCalendarService.getNextWorkingDay() must be implemented by adapter");
  }
}
