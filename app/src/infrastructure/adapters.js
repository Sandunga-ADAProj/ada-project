import { BankingPaymentGateway, BusinessCalendarService, NotificationGateway } from "../domain/ports.js";
import { BankTransaction } from "../domain/reconciliation.js";

/**
 * Infrastructure Layer: Adapters for outbound domain ports
 * Matches ClassDiagram-Structural-Adapter.pu
 */

export class BankingApiAdapter extends BankingPaymentGateway {
  constructor(externalClient = null) {
    super();
    this.externalClient = externalClient;
  }

  async fetchTransactionsSince(checkpoint) {
    if (this.externalClient && typeof this.externalClient.listCharges === "function") {
      const charges = await this.externalClient.listCharges(checkpoint);
      return charges.map((c) => new BankTransaction({
        txId: c.id,
        reference: c.reference || c.description || "",
        amountCents: c.amountCents ?? Math.round((c.amount || 0) * 100),
        valueDate: c.valueDate || new Date().toISOString().slice(0, 10),
        reconciled: Boolean(c.reconciled)
      }));
    }
    return [];
  }
}

export class SmtpNotificationAdapter extends NotificationGateway {
  constructor(smtpClient = null) {
    super();
    this.smtpClient = smtpClient;
    this.sentMessages = [];
  }

  async sendNotification(email, subject, body) {
    if (!email || !email.includes("@")) return false;
    if (this.smtpClient && typeof this.smtpClient.sendMail === "function") {
      await this.smtpClient.sendMail({ to: email, subject, text: body });
    }
    this.sentMessages.push({ email, subject, body, sentAt: new Date().toISOString() });
    return true;
  }
}

const DEFAULT_HOLIDAYS = {
  US: ["2026-01-01", "2026-07-04", "2026-11-26", "2026-12-25"],
  EU: ["2026-01-01", "2026-05-01", "2026-12-25", "2026-12-26"]
};

export class RegionalCalendarAdapter extends BusinessCalendarService {
  constructor(holidaysByRegion = DEFAULT_HOLIDAYS) {
    super();
    this.holidaysByRegion = holidaysByRegion;
  }

  isWorkingDay(dateIso, country = "US") {
    const dt = new Date(`${dateIso}T00:00:00Z`);
    const day = dt.getUTCDay();
    if (day === 0 || day === 6) return false;
    const region = country === "EU" || ["France", "Germany", "Spain", "United Kingdom"].includes(country) ? "EU" : "US";
    const list = this.holidaysByRegion[region] || [];
    return !list.includes(dateIso);
  }

  getNextWorkingDay(dateIso, country = "US") {
    const dt = new Date(`${dateIso}T00:00:00Z`);
    for (let i = 0; i < 30; i++) {
      const iso = dt.toISOString().slice(0, 10);
      if (this.isWorkingDay(iso, country)) return iso;
      dt.setUTCDate(dt.getUTCDate() + 1);
    }
    return dateIso;
  }
}
