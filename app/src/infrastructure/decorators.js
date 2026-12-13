import { NotificationGateway } from "../domain/ports.js";

/**
 * Infrastructure Layer: Decorator Pattern over NotificationGateway
 * Matches ClassDiagram-Structural-Decorator.pu
 */

export class NotificationDecorator extends NotificationGateway {
  constructor(wrappee) {
    super();
    this.wrappee = wrappee;
  }

  async sendNotification(email, subject, body) {
    return this.wrappee.sendNotification(email, subject, body);
  }
}

export class SmsNotificationDecorator extends NotificationDecorator {
  constructor(wrappee, smsSender = null) {
    super(wrappee);
    this.smsSender = smsSender;
  }

  async sendNotification(email, subject, body) {
    const sent = await super.sendNotification(email, subject, body);
    if (sent && this.smsSender) {
      await this.smsSender({ email, subject });
    }
    return sent;
  }
}

export class PortalAlertNotificationDecorator extends NotificationDecorator {
  constructor(wrappee, alertSink = []) {
    super(wrappee);
    this.alertSink = alertSink;
  }

  async sendNotification(email, subject, body) {
    const sent = await super.sendNotification(email, subject, body);
    if (sent) {
      this.alertSink.push({ email, subject, createdAt: new Date().toISOString() });
    }
    return sent;
  }
}

export class AuditLoggingNotificationDecorator extends NotificationDecorator {
  constructor(wrappee, auditLogger = null) {
    super(wrappee);
    this.auditLogger = auditLogger;
  }

  async sendNotification(email, subject, body) {
    const sent = await super.sendNotification(email, subject, body);
    if (this.auditLogger) {
      await this.auditLogger({ channel: "notification", email, subject, sent });
    }
    return sent;
  }
}
