/**
 * Access Control entities: AccessRole & User (com.invoicingsystem.domain)
 */

export class AccessRole {
  constructor({ roleId, name, permissions = [] }) {
    this.roleId = roleId;
    this.name = name;
    this.permissions = new Set(permissions);
  }

  hasPermission(permission) {
    return this.permissions.has(permission);
  }
}

export class User {
  constructor({ userId, name = "", email, title = "", active = true, assignedRoles = [] }) {
    this.userId = userId;
    this.name = name;
    this.email = email;
    this.title = title;
    this.active = Boolean(active);
    this.assignedRoles = assignedRoles;
  }

  hasPermission(permission) {
    if (!this.active) return false;
    return this.assignedRoles.some((role) => role.hasPermission(permission));
  }
}
