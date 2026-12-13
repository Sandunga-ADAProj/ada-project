import { Contact, Customer } from "../domain/crm.js";
import { CustomerStatus } from "../domain/enums.js";

/**
 * Application Layer: CustomerController (com.invoicingsystem.application)
 */
export class CustomerController {
  constructor(repository, notificationGateway = null) {
    this.repository = repository;
    this.notificationGateway = notificationGateway;
  }

  async registerCustomer(legalName, taxId, email, extra = {}) {
    if (!legalName || !email) {
      throw new Error("legalName and email are required");
    }
    const customerId = extra.customerId || `CUST-${Math.floor(1000 + Math.random() * 9000)}`;
    const customer = new Customer({
      customerId,
      name: extra.name || legalName,
      tradingName: extra.tradingName || legalName,
      legalName,
      taxId: taxId || "",
      taxVerified: Boolean(taxId),
      companyEmail: email,
      address: extra.address || "",
      city: extra.city || "",
      country: extra.country || "United States",
      currency: extra.currency || "USD",
      sector: extra.sector || "",
      status: CustomerStatus.ACTIVE,
      ownerUserId: extra.ownerUserId || "u2"
    });
    await this.repository.saveCustomer(customer);

    if (this.notificationGateway) {
      await this.notificationGateway.sendNotification(
        email,
        `Welcome to Sandunga — ${legalName}`,
        `Customer account ${customerId} has been registered.`
      );
    }
    return customer;
  }

  async manageContact(customerId, contactData) {
    const customer = await this.repository.findCustomerById(customerId);
    if (!customer) return false;
    const contact = contactData instanceof Contact
      ? contactData
      : new Contact({ ...contactData, customerId });
    await this.repository.saveContact(contact);
    return true;
  }

  async cancelCustomerAccount(customerId, reason = "") {
    const customer = await this.repository.findCustomerById(customerId);
    if (!customer) return false;
    customer.status = CustomerStatus.CANCELLED;
    await this.repository.saveCustomer(customer);
    await this.repository.logAudit("system", `customer:${customerId}`, `CANCEL:${reason}`);
    return true;
  }
}
