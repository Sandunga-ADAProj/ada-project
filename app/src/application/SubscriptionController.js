import { Subscription } from "../domain/crm.js";

/**
 * Application Layer: SubscriptionController (com.invoicingsystem.application)
 */
export class SubscriptionController {
  constructor(repository) {
    this.repository = repository;
  }

  async createSubscription(customerId, plan, startDate, options = {}) {
    const customer = await this.repository.findCustomerById(customerId);
    if (!customer) {
      throw new Error(`Customer not found: ${customerId}`);
    }
    const subscription = new Subscription({
      subscriptionId: options.subscriptionId || `SUB-${Date.now()}`,
      customerId,
      plan,
      startDate,
      billingAnchorDay: options.billingAnchorDay || 1,
      paymentTermsDays: options.paymentTermsDays || 30,
      priceCents: options.priceCents ?? plan.basePriceCents,
      active: false
    });
    subscription.activate();
    await this.repository.saveSubscription(subscription);
    return subscription;
  }

  async cancelSubscription(subscriptionId) {
    const sub = await this.repository.findSubscriptionById(subscriptionId);
    if (!sub) return;
    sub.cancel();
    await this.repository.saveSubscription(sub);
  }
}
